---
type: Decision
title: "the composer has three verbs, and Effect's constructors stay at every call site"
date: 2026-12-03
state: answered
---

Raised by the design panel: four candidates built as tested code in `scratchpad/experiments/identity/candidates/`
(`tokens`, `names`, `free`, `makers`) and judged under three lenses (the reader of call sites, types and run time,
the law and the migration). He was asked by dialog, with the recommended option first, and chose it.

- Question: which call-site shape does the identity package ship?
- Answer: "Verbs on the composer (Recommended)". `$I.id("Name")` where Effect takes a string (a schema class, a
  tagged error, a service, a reference, a middleware), `$I.annotate("Name", { description })` in a plain schema's
  pipe, and `$I.named("Name", { description })` where a record is taken (a check, a model's block). The
  constructors are Effect's and the library's own.
- Rationale: a reader sees Effect, and the language service still checks what it checks today (`classSelfMismatch`
  and the brand check fired through `$I.id` when the judges re-ran them). The 1,284 `annoteSchema` calls become
  `annotate` in place, and `annotate` keeps a schema's statics in any order. The name stays a string literal in a
  fixed argument, which a syntactic law can hold equal to its class, const, tag or block. Rejected: "A name value"
  (`$I("X").id`: one literal form, ranked first by the law judge, but `.id` on about 300 lines and a name that can
  be stored in a const) and "Makers" (`$I.Class`, `$I.TaggedError`, `$I.Service`: one name fewer on an error, but a
  wrong `Self` compiles silently through a maker, the brand check goes quiet, six law matchers stop reading the
  declarations they hold, and the makers restate Effect's overloads; ranked last under every lens).
- Reverse: add makers beside the verbs, with a law that re-checks `Self` and the brand.

Superseded in part, the same day:
[a check carries a plain record and no name](2026-12-03-a-check-carries-a-plain-record-and-no-name.md) takes checks
from `named`. The three verbs and their call shapes stand.
