---
type: Decision
title: "A category's words and a set of dimensions' text are said by the catalog, as value types"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options:
  - "With the catalog, as value types"
  - "As named cells on the Items table"
recommended: "With the catalog, as value types"
answer: "With the catalog, as value types"
---

Question: Items draws Category in the catalog's words ("Raw materials" for `raw-materials`) and Dimensions as
"69 × 27.3 × 45.4 cm", each by a function written in the Items table. Both types belong to the catalog and carry an
identifier ([report 10](../research/10-the-definition-as-a-schema.md)). Where should their words live?

Answer: with the catalog, as value types. The catalog says once how a category and a set of dimensions read, and
every table that shows one gets it with nothing written. A Category group heading, the facet list, the sort and the
search read the same words. "I chose; the agent recommended the same."

Rationale: [a domain value is described where it is owned](2026-12-04-three-levels-of-match.md) and never again.
It costs a change to the kit and to resolving a column, so that a value type's entry carries its words. Rejected:
two named cells on the Items table (a smaller change, and a second table showing a category would name the cell
again or show the raw code).

Reverse: the two become named cells of the Items table; the value types' entries are removed from the experiment's
kit.
