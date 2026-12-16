---
type: Decision
title: "A person's account id stands for no term"
date: 2026-12-16
state: answered
chose: benjamin
asked: dialog
options:
  - "No term"
  - "Point at memberAccount"
  - "Path to SignInAccount"
recommended: "No term"
answer: "No term"
---

Asked when a person on the People list gained their sign-in account id (`Person.userId`, pull request #2046) and the
pointer test asked for the field's mark.

**Question:** Every schema field carries a vocabulary mark and a row in the placement table. Which mark does
`Person.userId` carry?

**Answer:** I chose no term; the agent recommended the same.

- The field is marked `noTerm("Screen")`, as `OrganizationChoice.memberId` is: it is the key a role change or a
  removal names its target by, and it states nothing in the vocabulary.
- No term is added and no stored data changes.
- Pointing it at `inv:memberAccount`, or at a path to `inv:SignInAccount`, stays open for a later vocabulary change
  with its own decision.
