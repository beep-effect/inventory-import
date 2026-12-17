---
type: Decision
title: "An import's suggestions stay in D1; catalog-47 is set aside"
date: 2026-12-17
state: answered
chose: benjamin
asked: dialog
decides: goals/alchemy-domain-uptake#8
options:
  - "Stay in D1"
  - "Move to the object"
  - "Object, D1 keeps a count"
recommended: "Stay in D1"
answer: "Stay in D1"
---

Asked as move 8 began.

**Question:** catalog-47 would move each import's suggestions out of the D1 table `importSuggestion` and into a
Durable Object per import, with Drizzle. Since that item was written, three D1 writes have come to rely on the table
inside one atomic statement:

- the import-list write checks the suggestion count the review was judged on (`importLists.ts`);
- removing an import clears its suggestions in the same write (`importRemoving.ts`);
- the draft compares against them (`DraftStore.adapter.ts`).

An object outside D1 cannot take part in those writes. Where do suggestions live?

**Answer:** I chose to keep them in D1; the agent recommended the same. catalog-47 is set aside. Suggestions stay in
`importSuggestion` behind `SuggestionStore`, and no table is dropped on any stage. Because the Drizzle package was
added to the Alchemy pin only for this item, that change (#2092) was closed unmerged.

**Why:**
- A confirm is still judged on exactly the suggestions the screen showed, and a removal leaves none behind.
- Rejected, moving them to the object: the guards would read the object's count in a gap before their D1 write, and
  a removal would become two writes that can leave suggestions behind. Production would also need a migration that
  drops the table.
- Rejected, the object with a count kept in D1: two stores that must agree, and the largest build of the three.
