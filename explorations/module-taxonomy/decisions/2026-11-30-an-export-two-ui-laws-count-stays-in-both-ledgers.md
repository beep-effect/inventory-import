---
type: Decision
title: "an export two UI laws count stays in both ledgers"
date: 2026-11-30
state: answered
---

Rule `holds` of `laws block-files`, built in step 6 of [goals/ui-grammar](../../../goals/ui-grammar/PLAN.md), counts
some exports another law's ledger lists already: 31 of its 40 screen and component places are in
`fast-refresh:check`'s ledger, and 10 of those files are in an `atom-builds` ledger too
(`TableAssistant.screen.tsx` exports the atoms `assistantScreen` and `assistantPresent`). Asked by dialog, the
recommended option first. He chose the recommended option.

- Question: what happens to an export that rule `holds` and another UI law both count?
- Answer: "Keep both (Recommended)": each law counts it in its own ledger. Nothing changes.
- Rationale: each law guards its own rule: `fast-refresh` guards React refresh, `atom-builds` where an atom is built,
  `holds` the file's kind. Each pair of lines falls together when the export moves to its kind's file in steps 8 to
  13, and `holds` also reads the form package, which `fast-refresh` does not. Rejected: "Holds skips them" (the rule
  would read another law's rule to know what to leave out); "Retire fast-refresh later" (a plan step for a law that
  costs nothing to keep).
- Lands with: [goals/ui-grammar](../../../goals/ui-grammar/PLAN.md), step 6, the `block-files` rule `holds` pull
  request.
- Reverse: let `holds` leave out the components rows' exports that `fast-refresh:check` lists, outside the form
  package.
