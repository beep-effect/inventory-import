---
type: Decision
title: "an in-memory union sits in the rules file that reads it"
date: 2026-12-01
state: answered
---

Step 10 of [goals/ui-grammar](../../../goals/ui-grammar/PLAN.md) moves the review region's files into module
folders by kind. The decision of 2026-11-30 lets a union that only lives in memory stay a `Data.TaggedEnum`, but no
decision said which kind of file holds an exported one, and rule `holds` of `laws block-files` passes either. It
touches 9 unions in 3 files (`LoadState`, `RegionMode`, `WhyActions`, `Stop`, `Wanted`, `RowAnswer`, `Outcome`,
`Primary`, `OtherAnswer`), for example `RegionMode`, which catalog-web's `ReviewStep.screen.tsx` and both app
galleries import. Asked by dialog, the recommended option first; the recommended option was chosen. The answer came
on the night of 2026-12-01, while the orchestrator session reported that Benjamin had delegated decisions to it: it
is listed for him to confirm.

- Question: where does an exported `Data.TaggedEnum` of a UI package sit?
- Answer: "In the rules files (Recommended)": each sits in the `.rules.ts` beside the code that makes and reads it.
- Rationale: the domain does this already (`CellReading.rules.ts`), research 07 recommended it, and no file is
  added. Rejected: "A value file each" (9 more files under `values/`, each found by its name, for unions no schema
  describes).
- Lands with: [goals/ui-grammar](../../../goals/ui-grammar/PLAN.md), step 10.
- Reverse: move each union to a value file of its own and change its readers' import lines. No behaviour changes.
- Confirmed: Benjamin confirmed this by dialog with the orchestrator on 2026-12-02.
