---
type: Decision
title: "the law reads exported signatures for types declared under internal/"
date: 2026-12-03
state: answered
---

Raised by [goals/public-surface](../../../goals/public-surface/SPEC.md), step 4, from
[the census](../research/06-public-surface-census.md). He was asked by dialog, with the recommended option first,
and chose it.

The standard's PS-7: no public signature names a type declared under `internal/`. Outside the CLI, the UI packages
and the vendored ones, 11 exports name 17 internal types (`makeBetterAuthClient` takes `BrowserClient`;
catalog-domain's `CatalogState` has the eight `Mem…` row types). The law's reading of type imports sees 4 of the 11;
the rest take the type through an ordinary import. fallow's `private-type-leaks` measures file-local types and
cannot check it. The 11 are fixed either way: the type is declared in the public file.

- Question: how is PS-7 held afterwards?
- Answer: "Law reads signatures (Recommended)". `laws internals` grows a syntactic reading: an exported declaration
  whose written signature names a type imported from `internal/` is refused, whether the import is a type import,
  an ordinary one or a namespace. A type that is inferred and never written stays a review question, and the
  standard says so.
- Rationale: it catches every form found today at the cost of reading syntax the law already parses. Rejected:
  "Review question only" (nothing stops the next) and "Declaration emit in check" (it sees inferred types, but the
  emit fails today on some catalog declarations, TS2527 and TS7056, and adds time to every check).
- Lands with: [goals/public-surface](../../../goals/public-surface/PLAN.md): the 11 in their families' fix lanes
  (steps 6 to 10), the reading and its refusal at step 13, the review question at step 5.
- Reverse: drop the rule from the law and keep the review question.
