---
type: Decision
title: "Schema and unions leaves the encoded side as it is"
date: 2026-11-30
state: answered
---

137 places of the census for [schema-and-unions](../../../goals/schema-and-unions/SPEC.md) would change a stored or
wire shape if moved as first proposed. One example: a change number of 0 means "in force" in
`packages/catalog/domain/src/Review/DraftRows.projection.ts:376`. Asked by dialog on 2026-11-30. He chose the option
the agent recommended.

- Question: what may the goal do to what is stored in D1 and sent over the API?
- Answer: "Encoded side stays (Recommended)". No D1 column, stored value or API payload changes. The union or the
  `Option` exists on the decoded side only. A codec (`S.decodeTo`, `S.fromJsonString`) keeps writing what is stored
  today. No migration is written.
- What happens to the person's data: nothing. Stored rows read back unchanged.
- A place that cannot be done this way is listed and put to Benjamin.
- Rejected: a migration where the union reads better stored as a tag. Leaving the 137 places out.
- Where: the goal's SPEC, "Constraints", and each lane's round-trip test.
- Reverse: ask for each stored shape with the count of rows it touches.
