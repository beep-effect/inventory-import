---
type: Decision
title: "a web state file keeps its guards, and its other functions go to rules"
date: 2026-12-03
state: answered
---

Step 12 of [goals/ui-grammar](../../../goals/ui-grammar/PLAN.md) writes catalog-web's state files in the one shape.
The decisions of 2026-11-29 give a state file its five names (`State`, `Message`, `Intent`, `initial`, `update`) and
its own cases and guards, and send a shape another file imports to `values/`. They do not say where the other pure
functions over `State` go. `Upload.state.ts` has 4 (2 guards, `progressOf`, `fileNameOf`), `Draft.state.ts` has 13
helpers read by most of its 44 readers, and the new `ItemEditor.state.ts` would have 4; for example
`export const progressOf = (input: { readonly state: UploadState }): UploadProgress =>`. Asked by dialog on
2026-12-03, the recommended option first; the recommended option was chosen.

- Question: besides the five names, the cases and the guards, which functions may a web `.state.ts` export?
- Answer: "Guards stay, rest to rules (Recommended)".
- Rationale: boolean guards and predicates over `State` stay in the state file; every other function goes to
  `<Stem>.rules.ts`. The state file then reads as one machine, and the law needs no change. Rejected: "Any pure
  function stays" (fewer files, but the state file stops reading as a machine); "Five names and cases only" (the
  strictest reading, moving predicates out as well, for the most changed import lines and no gain).
- Lands with: [goals/ui-grammar](../../../goals/ui-grammar/PLAN.md), step 12, the machines' pull requests.
- Reverse: move the functions back into their state files and change their import lines. Nothing stored or shown
  changes.
