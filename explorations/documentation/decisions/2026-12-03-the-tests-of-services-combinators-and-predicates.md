---
type: Decision
title: "the tests of services, combinators and predicates take in what catalog-domain put under them"
date: 2026-12-03
state: answered
---

Raised by research [12](../research/12-the-list-on-catalog-domain.md), the first step of `doc-standard`. The
[category list](2026-12-03-the-category-list-is-thirteen-values.md) handed this step the tests of `getters`,
`converting` and `constructors` only ([their rewrite](2026-12-03-the-tests-of-getters-converting-and-constructors.md)).
Placing every export of catalog-domain stretched three other tests, which are Benjamin's to change. The tags placed
follow the recommended option of each question; any other answer re-tags the exports it names, by hand now or by
step 7's fixer, and changes no code.

- Question 1, `services` (group A, 26 exports): the list's test is "Is it asked for with `yield*`?". An aggregate and
  a saga are asked for that way too (`yield* Import`, `yield* CreateItems`), yet the list puts `Domain.Aggregate` under
  `models`, and it names no value for `Query`, `View`, `Projection`, `Stream`, `Saga`, `Policy`, `Api` or `Model`.
  - Decided by the declaration (Recommended): `Context.Service`, `Context.Reference`, `Domain.RequestContext`,
    `RpcMiddleware.Service` and a `…Shape` interface are `services`; every other block class of the domain kit is
    `models`. The form decides it, so step 7 generates it; 24 block classes stay `models`, `CurrentActor` and
    `Session` stay `services`.
  - The test as written: whatever is asked for with `yield*` is `services`, so the 2 sagas, the 4 aggregates and the
    other kit blocks asked for that way move from `models`, against the list's own naming of `Domain.Aggregate`.
- Question 2, `combinators` (group G, 4 exports: `answeredByRules`, `ownValue`, `stepDefect`,
  `storageInBackground`): the list's test is "Same model in and out?". Each takes an Effect and gives an Effect with
  another success or error type.
  - `combinators` takes in an Effect wrapped into an Effect (Recommended): the role Effect's own modules give such a
    function, and the tags as placed.
  - `programs`: an Effect in and out; but none of the four does work with a service, which is `programs`' test.
- Question 3, `predicates` (group H, 8 exports: `requireOwnedImport`, `requireOpenImport`, `openImport`,
  `openSeenImport`, `requireRowOfImport`, `openReview`, `openRowReview`, `mayRead`): the list's test is "Returns
  `boolean` or `x is T`?". Each is an Effect that goes on with the value it checked, or fails with a refusal where a
  predicate would answer false; `openImport` and `mayRead` read a service.
  - `predicates` takes in a check written as an Effect that fails with a refusal (Recommended): they answer "may this
    go on", and a reader looks for them beside the boolean checks; the tags as placed.
  - `programs` by the Effect form: the test stays as written, and all 8 move (`openImport` and `mayRead` fit
    `programs`' test outright; the other six do no work with a service, so `programs` takes them in instead).
- Answer: he was asked by dialog, with the recommended option first, and chose it each time. Question 1: "The
  declaration decides (Recommended)". Questions 2 and 3, asked as one: "Widen both tests (Recommended)", so
  `combinators` takes in an Effect wrapped into an Effect, and `predicates` takes in a check written as an Effect
  that fails with a refusal. The tags as placed stand.
- Rationale: the form decides `services`, so the tag is generated; a reader finds a wrapped Effect beside the other
  combinators and a refusing check beside the boolean ones. Rejected: "Whatever is asked for with yield*"; "Only
  combinators widens"; "Both go to programs".
- Reverse: each question is a re-tag of the exports it names; the list stays thirteen values.
