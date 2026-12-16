---
type: History
title: Clone and similar-code gate
description: The proof that a pull request adding a clone group or an unreviewed similar-code candidate fails its checks, and the zero clone groups measured on merged main.
---

# Clone and similar-code gate

The zero-duplication lane (session 368fcc5b) gathered this proof for step 10 and the acceptance box "A pull request
that adds a clone group or an unreviewed similar-code candidate fails its checks". Its gate facts were read back on
2026-12-09.

## A new clone group fails

Since #1422 (merged `e598ed832`), `clones:check` (`bun run beep laws clones`, inside "Check, test and build") requires
0 clone groups, and the fallow audit reports `introduced-clone-group` as an error ([root laws](2026-12-09-zero-duplication-root-laws.md)).
#1459 met it: its audit failed on a 16-line clone in `DecideRow.command.ts` until the clone had a reasoned entry
([named functions and import screens](2026-12-09-named-functions-and-screens.md)).

## An unreviewed similar-code candidate fails

- "Fallow similar code review" runs on `pull_request` and in merge groups since #1470 (merged `d090b7ee9`), which
  also put its name in `GitHub.stack.ts`'s required checks.
- It is a required check of main's ruleset 28105025 since about 15:30Z on 2026-12-09. It was set through the API,
  and only `required_status_checks` changed. The ruleset reads back three required checks: "Check, test and
  build", "Proofs and search of the model" and "Fallow similar code review".
- A failing case: #1463's merge group failed the review in run 48331131089
  (`gh-readonly-queue/main/pr-1463-211af00a3…`), and it did not land until a later head passed it. It merged as
  `125ed3ff9`.
- #1464 failed the same review for two candidates with no verdict, and passed once each had a reviewed verdict.

## Zero clone groups on merged main

On main `39ca0fe91`, `fallow dupes` prints 0 clone groups, with 20 entries under `duplicates.ignoredClones`, each
with its reason in `.fallowrc.jsonc` ([named functions and import screens](2026-12-09-named-functions-and-screens.md#measured-on-merged-main)).
