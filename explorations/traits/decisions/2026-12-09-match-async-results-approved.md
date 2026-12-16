---
type: Decision
title: "The trait match-async-results is approved, for two or more states"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "Two or more states"
  - "Every guard"
  - "Chains + Option extraction"
recommended: "Two or more states"
answer: "Two or more states"
decides: goals/async-result-match
---

I asked for a trait that prefers `AsyncResult.match` over `if` statements and guards, pointing at the Consent
screen, and for the codebase to be migrated to it in a goal of its own. I approved
[match-async-results](../../../.agents/traits/match-async-results.md) as drafted ("Save as shown"), and for its scope
I chose "Two or more states". The agent recommended the same on both.

Code that picks between two or more states of one `AsyncResult` (Initial, Failure, Success and its `waiting` flag)
uses `AsyncResult.match`, or `matchWithError` / `matchWithWaiting` where that split is the one the code makes. A lone
single-state test used as a boolean or a lone conditional keeps its guard, and test assertions keep theirs. A
migration keeps the branch a waiting result takes today. The other options offered were "Every guard" (single-state
checks too) and "Chains + Option extraction" (the chains plus the `isFailure(r) && !r.waiting ? O.some(...) :
O.none()` extractors).

A law cannot decide this: whether two guards pick between states of one result, or test two unrelated facts, is a
reading of the code ([TR-1](../../../docs/standards/traits.md#tr-1-a-trait-holds-only-a-rule-no-law-can-decide)).
