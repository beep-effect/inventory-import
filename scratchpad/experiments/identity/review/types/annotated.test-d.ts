/**
 * `Annotated<Schema>` and the inference of `annotate`, put on record: statics that share a key with `S.Top` or with
 * the rebuilt schema, a wide schema type, a pipe of several steps, a field of a struct, and the pipeable form called
 * with no schema in sight. Read by `bun run scratch:check`, never run.
 */
import type * as Brand from "effect/Brand"
import { pipe } from "effect/Function"
import * as S from "effect/Schema"
import { expectTypeOf } from "vitest"

import { LiteralKit } from "@beep/schema/LiteralKit"

import type * as Identity from "../../Identity.ts"
import { $I } from "../../internal/identity.ts"

// A static whose key is one of S.Top's: `Omit` drops it from the type, the run time's `protocol` list skips the same
// keys, and the rebuilt schema's own member stands. Type and run time agree. Withdrawn.
declare const withMake: S.String & { readonly make: (n: number) => string }
expectTypeOf($I.annotate(withMake, "Word", { description: "d" }).make).toEqualTypeOf<S.String["make"]>()

// A static whose key is one of the rebuilt schema's: the rebuilt one wins in the type, and at run time
// `keepStatics` skips a key the rebuilt object already owns. Agree. Withdrawn.
declare const withFields: S.Struct<{ readonly a: S.String }> & { readonly fields: "mine" }
expectTypeOf($I.annotate(withFields, "Thing", { description: "d" }).fields).toEqualTypeOf<{ readonly a: S.String }>()

// A wide schema type: S.Top keeps nothing to check `examples` against, so any examples pass. Inherent to a value
// typed S.Top; no hole of the composer's.
declare const top: S.Top
expectTypeOf($I.annotate(top, "Any", { description: "d", examples: [1, "x"] })).toEqualTypeOf<Identity.Annotated<S.Top>>()
declare const codec: S.Codec<number, string>
expectTypeOf($I.annotate(codec, "Amount", { description: "d" }).Type).toEqualTypeOf<number>()
// @ts-expect-error a codec's Type still checks the examples
$I.annotate(codec, "Amount", { description: "d", examples: ["x"] })

// The pipeable form with no schema in sight: Schema is inferred as its constraint, S.Top, so the record is checked
// against nothing, and the function it returns takes any schema and answers `Annotated<S.Top>`: the schema's type is
// gone. Accepted, and should not be. Close in the type (Proposed: `Schema extends S.Top = never`, so the function
// refuses every schema).
const loose = $I.annotate("Word", { description: "d", examples: [1] })
expectTypeOf(loose).toEqualTypeOf<(self: S.Top) => Identity.Annotated<S.Top>>()
const word = S.String.pipe(loose)
expectTypeOf(word).toEqualTypeOf<Identity.Annotated<S.Top>>()
expectTypeOf(word.Type).toEqualTypeOf<unknown>()

// In a pipe of several steps the schema is inferred where `annotate` stands. A step after it answers the schema's
// own `Rebuild`: `LiteralKit` rebuilds as itself, so its statics survive a later `.check` too. Withdrawn.
const Zone = LiteralKit(["front", "back"]).pipe($I.annotate("Zone", { description: "d", examples: ["front"] }))
expectTypeOf(Zone.Enum.front).toEqualTypeOf<"front">()
const ZoneChecked = LiteralKit(["front", "back"])
  .pipe($I.annotate("ZoneChecked", { description: "d" }))
  .check(S.makeFilter((z: "front" | "back") => z !== "back"))
expectTypeOf<"Enum" extends keyof typeof ZoneChecked ? true : false>().toEqualTypeOf<true>()
// @ts-expect-error examples are checked against the schema at that step of a pipe
S.String.pipe(S.brand("Code"), $I.annotate("Code", { description: "d", examples: [1] }))
expectTypeOf(pipe(S.Finite, S.brand("Amount"), $I.annotate("Amount", { description: "d" })).Type).toEqualTypeOf<
  number & Brand.Brand<"Amount">
>()

// Inside a struct's fields: inferred as anywhere else.
const Box = S.Struct({ size: S.Int.pipe($I.annotate("Size", { description: "d", examples: [3] })) })
expectTypeOf(Box.fields.size.Type).toEqualTypeOf<number>()
// @ts-expect-error and checked
S.Struct({ size: S.Int.pipe($I.annotate("Size", { description: "d", examples: ["3"] })) })
