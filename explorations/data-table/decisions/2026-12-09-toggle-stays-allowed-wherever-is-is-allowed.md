---
type: Decision
title: "Toggle stays allowed wherever \"is\" is allowed"
date: 2026-12-09
state: answered
decides: goals/data-table#1
chose: benjamin
asked: dialog
options:
  - "Keep the rule as is"
  - "Toggle only on yes/no"
recommended: "Keep the rule as is"
answer: "Keep the rule as is"
---

`filterInputsFor` in `@beep/table-schema` allows an input on a data type when the type allows every leaf the input
writes. Toggle writes only `Eq`, so it is allowed on every type that allows "is", text included. What a column shows
is the kit's choice, and the kit gives Toggle only to yes/no columns, so a text column never shows it.

Benjamin chose to keep the rule as it is; the agent recommended the same. Step 1 fixed only the `Offers.ts` example,
which had left Toggle out of a text column's allowed inputs.

Rejected: allowing Toggle only on Boolean, which would make offering it on a text column a compile error. Nothing on
screen would change, and it would cost a change to the rule and its tests.

To reverse: narrow `inputOperators` or `filterInputsFor` to Boolean for Toggle, in a new decision that supersedes this
one.
