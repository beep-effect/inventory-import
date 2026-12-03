---
type: Decision
title: "an S.Class or S.TaggedError takes a plain record, and the law holds its description"
date: 2026-12-03
state: answered
---

Raised by the design panel's judges: in every candidate that keeps Effect's constructors, a class or a tagged error
with no description compiles, because the record is Effect's own. About 230 class and error declarations take one;
the 614 `S.Opaque` classes, every plain schema and every block go through `annotate` or `named`, where the type
requires it. He was asked by dialog, with the recommended option first, and chose it.

- Question: how is the description held on an `S.Class` or `S.TaggedError`?
- Answer: "A plain record, held by the law (Recommended)". `{ description: "..." }` as Effect documents it; the
  identity law refuses a class or an error whose record has no description.
- Rationale: the name is written three times on a class and four on an error, not once more for the record, and the
  law reads that position already. Rejected: "The record from the composer" (`$I.named("Count", { description })`:
  required by the type, at the cost of the name once more and one more agreement to hold).
- Amends: [a description is required by the type](2026-12-03-a-description-is-required-by-the-type.md), which
  stands for everything the composer builds and is held by the law for these two forms.
- Reverse: require `$I.named` in the record's place.
