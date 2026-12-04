---
type: Decision
title: "A derived object type's API name is the row schema's whole identifier, and its display name the last part"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options:
  - "Whole identifier as the name, last part to read"
  - "Last part for both"
  - "Whole identifier for both"
recommended: "Whole identifier as the name, last part to read"
answer: "Whole identifier as the name, last part to read"
---

Question: since the identity redesign, a row schema's identifier is its package's name and its own
(`@inventory/catalog-contract/StoredItem`). What does the table's derived object type take from it?

Answer: the API name is the whole identifier, and the display name is its last part in sentence case ("Stored
item").

Rationale: two packages with a row of one name never share an API name, and the label reads as a person expects.
The same last-part rule already words a value type in a mismatch cell. Rejected: the last part for both, shorter in
a URL and a stored view, with that collision; the whole identifier for both, which reads
"@inventory/catalog-contract/stored item" until a screen relabels it.

Reverse: one line of `Metadata.fromSchema`.
