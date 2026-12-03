---
type: Decision
title: "getters, converting and constructors are told apart by what a function gives back and who reads its text"
date: 2026-12-03
state: answered
---

Raised by research [12](../research/12-the-list-on-catalog-domain.md), the first step of `doc-standard`. The
[category list](2026-12-03-the-category-list-is-thirteen-values.md) left these three tests to be sharpened on
catalog-domain's cases and asked Benjamin only for a value that had to be added or split. None had to be: every one
of the 1,033 records took one of the thirteen values. So this file rewrites the wording of those three tests within
the list and needs no dialog. The package also stretched the tests of three values the list did not hand to this
step (`services`, `combinators`, `predicates`); those are his, and are asked in
[the tests of services, combinators and predicates](2026-12-03-the-tests-of-services-combinators-and-predicates.md).

- Question: what are the decision tests of `getters`, `converting` and `constructors`?
- Answer, the three tests as rewritten:

  | Value | Decision test |
  | --- | --- |
  | constructors | Does it make a value of a model from loose parts (field values, options, a function per field) or from nothing, not from a value of a model it reads? A fixed value is a constructor when it is a case of a model: made with the model's `make` (an agent's run, an empty cell, a ready-made refusal), or the model's empty or initial state. A setting typed by a model (a mode literal, an options object) stays `constants`. Its name and the file that declares its result do not count. |
  | getters | Does it answer something read or worked out of its input, in memory: a part as it is held (a field, a cell's stored text, a word of a list), a count, a plan, a page, one in-memory model made into another? It is not a getter when it answers a `boolean` (`predicates`), the type it was handed (`combinators`), an Effect that needs a service (`programs`), or text it writes (below). |
  | converting | Does it write text, bytes, JSON, or a stored or wire form that code reads back or compares, or read such a form into a value: a parse, a read, a decode, an encode, a canonical spelling, a pattern, a digest, an id or key spelled from parts (`itemKeyOf`, `nameUuidOf`, `planToken`), a cell's text chosen for the review to parse (`reviewText`)? Text written for a person (a sentence, a shown cell, a CSV the person opens) is `formatting`. A schema that codes is `models` by its form; a function that returns one is `converting`. |

  The line between `getters` and `converting` is on the output: a text a getter answers is one it found held in its
  input; a text that is written, spelled or chosen from the input for code to read back is `converting`. What the
  function takes does not decide it: `characters` and `wordsLeftOut` take a plain word and answer a count, and are
  getters.
- Rationale: the hard cases of the package were settled every time by what the function gives back and who reads the
  text it writes (K, N and Q of research 12), and the `getters`/`constructors` cases by what it takes (L: 23 cases,
  one of them named `makeContext`). A test on the file that declares the result would have turned 11 getters into
  constructors, `standingOf`, which answers a literal, among them; a test on the name would have followed
  `makeContext`. The fixed cases of group I satisfy both the list's `constructors` test ("Returns the model, takes no
  model?") and its `constants` test ("No input?"); this rewrite of the `constructors` test settles that overlap in
  `constructors`' favour for a case of a model, and leaves settings, limits and sentences in `constants`, whose test
  is not changed. Rejected: none put to a dialog.
- Open under it, for step 7's generator, not a value: refusal unions and service unions need their members' forms
  (19 types); ten properties are typed as plain predicates and reached only through their registration on an
  aggregate or a relation; one function returns a Layer.
- Reverse: restore the three rows of the list decision's table; the tags placed on catalog-domain move back where the
  old wording sends them (the 8 text-writing functions of research 12 groups K, N and Q to `getters`).
