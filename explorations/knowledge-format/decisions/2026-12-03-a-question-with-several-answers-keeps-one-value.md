---
type: Decision
title: "A question with several answers keeps one value in `recommended` and one in `answer`"
date: 2026-12-03
state: answered
chose: benjamin
asked: dialog
options:
  - "One value each"
  - "Lists compared as sets"
  - "One file per option"
recommended: "One value each"
answer: "One value each"
reversal: "Let `recommended` and `answer` be lists of option labels, and compute agreement as the two sets being equal."
---

Question: some questions take several answers at once. [The four things the standard must give](2026-12-03-the-four-things-the-standard-must-give.md) is one: four options, all four chosen, three recommended. The who-chose fields of step 2 of [`decisions-frozen`](../../../goals/decisions-frozen/SPEC.md) hold one label in `recommended` and one in `answer`. How does a decision record a question with several answers?

Answer: one value each. `recommended` and `answer` stay one text; the writer offers the sets as the options ("All four", "The first three"), so the recommended set and the chosen set are each one label, and agreement compares the two as it does everywhere else. He was asked by dialog, with this option first. "I chose; the agent recommended the same."

Rationale: one decision file stays one choice, the fields keep one shape, and the check and the list need no second path. A set that differs from the recommended one by a single option reads `against`, which is true: he did not take the recommendation. Rejected: lists compared as sets, which gives one field two shapes; one decision file per option, which turns one question of the dialog into several files to write and to supersede.
