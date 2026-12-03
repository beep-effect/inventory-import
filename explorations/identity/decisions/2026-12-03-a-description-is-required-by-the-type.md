---
type: Decision
title: "a description is required by the type wherever the composer names a schema, an error or a block"
date: 2026-12-03
state: answered
---

Raised by research [01](../research/01-composer-usage.md) and [02](../research/02-unidentified-sites.md): all
1,458 composer annotation calls pass a literal description; of the 421 unnamed classes and exports, 360 already
carry one and 61 have none. He was asked by dialog, with the recommended option first, and chose it.

- Question: is a `description` required wherever the composer names something?
- Answer: "Required by the type (Recommended)". A schema, an error or a block cannot be named without a
  description: leaving it out is a type error, so the law has nothing to check. The 61 places with none get one
  written when they are converted. A service key stays a bare string, since `Context.Service` takes no annotations.
- Rationale: the compiler holds what the schema-first standard asks for. Rejected: "Optional" (a description stays
  a habit).
- Reverse: make the member optional in the annotation's type.

Superseded in part, the same day: [a class's or an error's record is plain, and the law holds its
description](2026-12-03-a-class-or-error-record-is-plain-and-the-law-holds-its-description.md). The type requires a
description through `annotate` and `named`; the law requires it in a class's or an error's record.
