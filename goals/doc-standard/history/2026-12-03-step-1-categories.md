---
type: History
title: "Step 1: the thirteen categories on catalog-domain, 2026-12-03"
description: What step 1 of doc-standard placed on packages/catalog/domain, where its findings are written, and what it leaves for the later steps.
from: goals/doc-standard
---

# Step 1: the thirteen categories on catalog-domain, 2026-12-03

This entry belongs under step 1 of [PLAN.md](../PLAN.md). It is kept here because PLAN.md takes no new prose on a
branch that changes code.

- **Placed.** Every export of `packages/catalog/domain` carries one `@category` of the thirteen: 1,041 records, 611
  decided by their form and 430 read by hand. The 405 type and namespace twins of a value carry no block. Doc
  comments changed, and the four `export const { guards, cases, isAnyOf } = State` statements were each split into
  three exports so that each has its own category; no behaviour changed.
- **Written down.** The count per value and every export that was hard to place, in
  [research 12](../../../explorations/documentation/research/12-the-list-on-catalog-domain.md); the rewritten tests,
  in [the tests of getters, converting and constructors](../../../explorations/documentation/decisions/2026-12-03-the-tests-of-getters-converting-and-constructors.md).
  No value was added or split, so that decision is answered within the list decision. What the package stretched in
  the tests of `services`, `combinators` and `predicates` is Benjamin's, in
  [an open decision](../../../explorations/documentation/decisions/2026-12-03-the-tests-of-services-combinators-and-predicates.md);
  the 38 exports of groups A, G and H carry its recommended options until he answers.
- **Left for step 7.** The generator cannot decide from the form alone 14 refusal unions and 5 service unions (their
  members decide), 10 properties typed as plain predicates (their registration on an aggregate or relation decides),
  and one function that returns a Layer.
- **Left for step 10.** The `@since 0.0.0` tags are still on the records; the refused-tags fixer removes them.
