---
type: Decision
title: "A field picked by hand to its heading's own column reads \"By its heading\""
date: 2026-11-29
state: answered
reversal: "Record how each column was settled in the import's events (a new event field), and read a person's pick from it."
---

Question: what the Match step's "Matched" says for a field picked by hand to the column its heading already gave, now
that the model records nothing for such a pick ("Nothing recorded", the same day).

Answer: "By its heading". The pick records nothing, so the field reads as its heading's. I chose; the agent recommended
the same. Rejected: "By a person", as today, with how each column was settled recorded in the import's events (a new
event field).

What happens to the person's data: items.csv with column A "SKU", A picked by hand for SKU: the field reads "By its
heading" where it read "By a person". The column, every row and every count read the same; only that word changes.
No new event field. Not built yet on screen; `ImportReview`'s `choices` read it so (catalog-12,
`packages/catalog/domain/src/Draft/ReviewChoices.rules.ts`).
