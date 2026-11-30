---
type: Decision
title: "a flat package's tests stay flat"
date: 2026-11-30
state: answered
---

[The client and the kit stay flat](2026-11-29-review-and-the-app-get-module-folders-the-client-and-the-kit-stay-flat.md),
and with the kit the form package. Under
[four smaller conventions](2026-11-29-four-smaller-conventions-join-the-ui-grammar.md) a test sits in
`test/<Module>/`; a flat package has no module. Counted on 2026-11-30: the client has 18 tests, the kit 15, the form
package 3, each flat in `test/`. Asked by dialog, the recommended option first. He chose the recommended option.

- Question: does the `module-folders` law ask anything of the three flat packages' tests?
- Answer: "No: flat, as the package is (Recommended)": the law reads only packages that list module folders. No
  test of the three moves.
- Rationale: the reason the package is flat holds for its tests. Rejected: "test/<Stem>/ for each source file"
  (36 tests move into folders of one or two files).
- Lands with: [goals/ui-grammar](../../../goals/ui-grammar/PLAN.md), step 6, `module-folders`.
- Reverse: have the law read the three packages' test folders too.
