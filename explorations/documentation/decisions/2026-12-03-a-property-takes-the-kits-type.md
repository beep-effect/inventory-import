---
type: Decision
title: "a property of the model takes the kit's type, so its category is generated"
date: 2026-12-03
state: answered
---

Raised by research [12](../research/12-the-list-on-catalog-domain.md): ten properties of catalog-domain's model
(`OutcomesAddUpToTheRows` among them) are typed as a plain `(s) => boolean`, so a generator that reads the
declaration's type cannot see that they are `properties`. He was asked by dialog, with the recommended option
first, and chose it.

- Question: how does `properties` reach a property typed as a plain boolean function?
- Answer: "Give them the kit's type (Recommended)". In `doc-migration` each of the ten is given the type the
  aggregate's invariants and relations already take. Until then the tag on them is written by hand.
- Rationale: a type-only change; the generator stays a rule on one file's declarations, and no generated value is
  written by a person. Rejected: "Generator reads the registration" (the law would read across files);
  "Hand-written properties allowed" (the closed list's check would be weaker).
- Reverse: let the law accept a hand-written `properties` on a boolean function.
