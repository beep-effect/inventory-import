---
type: Decision
title: "getters, converting and constructors are told apart by what a function takes and who reads its text"
date: 2026-12-03
state: answered
---

Raised by research [12](../research/12-the-list-on-catalog-domain.md), the first step of `doc-standard`. The
[category list](2026-12-03-the-category-list-is-thirteen-values.md) left these three tests to be sharpened on
catalog-domain's cases and asked Benjamin only for a value that had to be added or split. None had to be: every one
of the 1,029 records took one of the thirteen values. So this file rewrites wording within the list and needs no
dialog; a value added or split would have been his.

- Question: what are the decision tests of `getters`, `converting` and `constructors`?
- Answer, the three tests as rewritten:

  | Value | Decision test |
  | --- | --- |
  | constructors | Does it make a value from loose parts (field values, options, a function per field) or from nothing, not from a value of a model it reads? A fixed case of a model, such as an empty state or a ready-made refusal, is a constructor. Its name and the file that declares its result do not count. |
  | getters | Does it take one or more values of a model and answer something read or worked out from them, in memory, that is not a `boolean` (`predicates`), not the type it was handed (`combinators`), not text (`converting` or `formatting`) and not an Effect that needs a service (`programs`)? A plan, counts, a page, an id or a key worked out of a model, and one in-memory model made into another, are getters. |
  | converting | Does it cross between a value and text, bytes, JSON, or a stored or wire form that code reads back: a parse, a read, a decode, an encode, a canonical spelling, a pattern or a key another system compares? Text written for a person (a sentence, a shown cell, a CSV the person opens) is `formatting`. A schema that codes is `models` by its form; a function that returns one is `converting`. |

  Beside the three, four definitions gain a sentence, and no value moves between them because of it:
  `constants` is a fixed value that is not a case of a model (a limit, a setting, a word list, a fixed sentence, a
  table, a formatter); `combinators` includes a `decide`, as the list already names, and an Effect wrapped into an
  Effect; `services` is decided by the declaration (`Context.Service`, `Context.Reference`, `Domain.RequestContext`,
  `RpcMiddleware.Service`, a `…Shape` interface), since an aggregate's or a saga's handle is asked for with `yield*`
  too, and every other block class of the domain kit is `models`; `predicates` includes a check written as an Effect
  that fails with a refusal where a predicate would answer false.
- Rationale: the hard cases of the package were settled every time by what the function takes (L: 23 cases between
  getters and constructors, one of them named `makeContext`) and by who reads the text it writes (K, N and Q: 34
  cases). A test on the file that declares the result would have turned 11 getters into constructors, `standingOf`,
  which answers a literal, among them; a test on the name would have followed `makeContext`. Rejected: none put to a dialog.
- Open under it, for step 7's generator, not a value: refusal unions and service unions need their members' forms
  (19 types); ten properties are typed as plain predicates and reached only through their registration on an
  aggregate or a relation; one function returns a Layer.
- Reverse: restore the three rows of the list decision's table; the tags placed on catalog-domain stay valid under
  either wording.
