---
type: Decision
title: "noticeWords is renamed in catalog-web's own step, not in the pilot"
date: 2026-11-30
state: answered
---

Met by the pilot (step 3 of [goals/ui-grammar](../../../goals/ui-grammar/PLAN.md)). `noticeWords` in
`Notices/Notices.rules.ts` is a function that answers a notice's title and text. Under
[four smaller conventions](2026-11-29-four-smaller-conventions-join-the-ui-grammar.md), `...Words` is a table of
constants in a `.data.ts` file and a function that builds a sentence is named `...Sentence`. Three tests call
`noticeWords` by name. Asked by dialog, the recommended option first. He chose the recommended option.

- Question: when is it renamed?
- Answer: "In step 12, with catalog-web (Recommended)": step 6's words law lists it in its ledger of today's
  failures; the rename (to `noticeSentence`) and the three tests' calls change when `packages/catalog/web` takes its
  turn, with the package's other `...Words` functions.
- Rationale: the pilot shows the folder and the kinds; a rename of one of about twenty such functions tells nothing
  the law's ledger does not. Rejected: "In step 6, with the law"; "Now, in the pilot"; "It keeps its name" (an
  exception the law would have to spell out).
- Lands with: [goals/ui-grammar](../../../goals/ui-grammar/PLAN.md), steps 6 and 12.
- Reverse: rename it sooner; three tests' calls follow.
