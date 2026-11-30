---
type: Decision
title: "the UI grammar is a goal, ui-grammar: a pilot, then the laws, then each package when no open pull request touches it"
date: 2026-11-29
state: answered
---

Raised when the first twelve decisions on the UI packages were recorded. Three questions of one dialog, the
recommended option first in each. He chose the recommended option in each.

- Question: what do the decisions become?
- Answer: "A goal, ui-grammar (Recommended)": `goals/ui-grammar/SPEC.md` and `PLAN.md`, from this packet, in one
  pull request with the decision files. Building starts only after he has read that pull request. Rejected: "The
  decisions only, for now"; "A brief first, then the goal".

- Question: in what order is it built?
- Answer: "A pilot, then the laws, then each package (Recommended)": first the two examples he was shown, built to
  the whole grammar and seen on screen (`packages/catalog/web`'s notices and the kit's `PageHeader` as a flat
  compound); then each law with a ledger of today's failures that may only shrink; then one package at a time (the
  browser package, the kit, the client, the review region, `access/web`, `catalog/web`, the app). Rejected: "The
  laws first, then each package" (a rule that turns out wrong is found late); "Each package, the laws last" (nothing
  stops new code written the old way meanwhile).

- Question: how do its steps fit beside the goals that change the same files (forms steps 4 to 7, dual-everywhere,
  promise-ledger, test-services)?
- Answer: "Each package waits its turn (Recommended)": the pilot and the laws start once the goal is merged; a
  package's bulk move starts only when no open pull request touches that package, and the slot is asked of the
  orchestrator. Rejected: "Wait for the forms goal to finish"; "Start every package now".

- Reverse: mark the goal dropped; the decisions stand without it.
