---
type: Decision
title: "the web state file's shape is held by a law from step 6: the five names and read whole"
date: 2026-11-30
state: answered
governs:
  - packages/tooling/tool/cli/src/commands/Laws/internal/stateFilesCode.ts
---

[A web state file has one shape](2026-11-29-a-web-state-file-has-one-shape.md): it exports `State`, `Message`,
`Intent`, `initial` and `update` and is read whole as `<Stem>State`. The plan's list of step 6's laws did not name
it. Counted on 2026-11-30: three files miss 15 of the names (`Draft`, `Upload`, `Conversation`), and 75 imports in
46 files pick names instead of reading the file whole (21 source, 25 test; two in the pilot's `Notices` files).
Asked by dialog, the recommended option first. He chose the recommended option.

- Question: when does a law hold the shape?
- Answer: "Step 6: names and read-whole (Recommended)": a rule of `laws block-files` for the web layer, source and
  tests alike. The 15 names and 75 imports start in its ledger, so a new web state file of another shape is refused
  at once. The pilot's two import lines are changed to read the file whole in that pull request.
- Rationale: steps 11 and 13 write new state files before step 12 reshapes the old ones; the mechanism exists for
  events and commands. Rejected: "Step 6: the names only" (how a state file is imported stays unread); "Step 12,
  with catalog-web" (until then a new state file of another shape passes).
- Lands with: [goals/ui-grammar](../../../goals/ui-grammar/PLAN.md), step 6, `block-files-state`.
- Reverse: drop the rule or its read-whole half; the names may stay.
