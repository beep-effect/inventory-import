---
type: Decision
title: "A union is a schema union unless it lives only in memory"
date: 2026-11-30
state: answered
---

SF-6 of `docs/standards/schema-first.md` says every finite set of cases is a schema tagged union. The ruling of
2026-11-19 ([DECISIONS.md](../DECISIONS.md), the review's `Action`) allowed a `Data.TaggedEnum` for cases that are
never decoded. 22 uses of `Data.taggedEnum` exist in 8 files. Asked by dialog on 2026-11-30, for
[schema-and-unions](../../../goals/schema-and-unions/SPEC.md). He chose the option the agent recommended.

- Question: when is a set of cases a schema union, and when a `Data.TaggedEnum`?
- Answer: "Split by boundary (Recommended)". Cases that are decoded, stored, sent, generated or named in a contract
  are a schema union: a `LiteralKit` with `S.toTaggedUnion`, or `S.TaggedUnion` for plain `_tag` cases. Cases made
  and read only in memory may be a `Data.TaggedEnum`. SF-6 gains this split.
- What it may change: nothing. The 22 uses stay.
- Rejected: a schema union everywhere (in-memory state pays for a codec it never uses). A `Data.TaggedEnum` only
  where the union has a type parameter.
- Where: the goal's step 2 writes it into SF-6.
- Reverse: restore SF-6's text and turn each `Data.TaggedEnum` into a schema union.
