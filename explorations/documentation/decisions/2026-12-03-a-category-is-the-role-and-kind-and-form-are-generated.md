---
type: Decision
title: "@category names only an export's role in its module; the module kind and the declaration's form are facets the tool derives"
date: 2026-12-03
state: answered
---

Raised by research [10](../research/10-a-category-taxonomy.md): 2,948 `@category` tags of our own use 60 values;
about 34% only repeat the file's kind, and the kind and the declaration's form together predict 80.5% of them. He
was asked by dialog, with the recommended option first, and chose it.

- Question: which taxonomy is adopted?
- Answer: "Role only; kind and form generated (Recommended)", design B of the report. `@category` names the
  export's role in its module, from a closed list with a decision test for each value. The module kind and the
  declaration's form are separate facets the tool derives, so no category repeats a file ending. Where the form
  decides the role, the tag is generated.
- Rationale: 66% of today's tags become generated, 474 are renamed and about 441 to 524 need a reader. Rejected:
  "Effect's roles, written on every export" (671 tags would still restate the kind); "Role plus a written subject
  tag" (the subject repeats the folder on 75% of files).
- Open under it: the closed list itself and its decision tests; the report's sample put 35% of the hand-read cases
  between `getters`, `converting` and `constructors`, so those three tests are sharpened before the list is fixed.
- Reverse: write the kind's value back as the category with a command; the facets stay.
