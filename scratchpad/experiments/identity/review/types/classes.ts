/**
 * Three classes, each then given to `annotate` as the design's type allows: an `S.Class`, an `S.TaggedError` and an
 * `S.Opaque`. Read by `classes.test-d.ts` (the types) and `classes.test.ts` (the run time).
 *
 * @packageDocumentation
 */
import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"

/** A count. */
export class Count extends S.Class<Count, { readonly brand: unique symbol }>($I.id("Count"))(
  { n: S.Int },
  { description: "A count" }
) {}
/** Nothing there. */
export class Missing extends S.TaggedError<Missing, { readonly brand: unique symbol }>($I.id("Missing"))(
  "Missing",
  { code: S.String },
  { description: "Nothing there" }
) {}
/** An opaque struct. */
export class Op extends S.Opaque<Op, { readonly brand: unique symbol }>()(
  S.Struct({ a: S.String }).pipe($I.annotate("Op", { description: "An opaque struct" }))
) {}

// Accepted on all three, data-first and in a pipe, and should not be: the law says a class takes `$I.id`, and the
// type can say it where the person types. Close in the type (Proposed: NotAClass); the law then has nothing to read.
export const countAnnotated = Count.pipe($I.annotate("CountAgain", { description: "d" }))
export const missingAnnotated = $I.annotate(Missing, "MissingAgain", { description: "d" })
export const opAnnotated = Op.pipe($I.annotate("OpAgain", { description: "d" }))
