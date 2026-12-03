/**
 * The types of `Proposed.ts`, held: the design's `$I` is assignable to them with no assertion, every hole on record
 * in the sibling files is refused, and every call the root scenarios make still compiles with the literal types the
 * design keeps.
 */
import * as Domain from "@alchemy.run/domain"
import type * as Brand from "effect/Brand"
import { dual, pipe } from "effect/Function"
import * as S from "effect/Schema"
import { expectTypeOf } from "vitest"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"
import type * as Identity from "../../Identity.ts"
import * as Proposed from "./Proposed.ts"

const $P = Proposed.narrow($I)

// What the design accepts stays accepted, with the same types.
expectTypeOf($P.id("Role")).toEqualTypeOf<"@inventory/probe/Role">()
expectTypeOf($P.id("Shelf2")).toEqualTypeOf<"@inventory/probe/Shelf2">()
expectTypeOf($P.named("Role", { description: "d" }).identifier).toEqualTypeOf<"@inventory/probe/Role">()
expectTypeOf($P.named({ description: "d" })("Role").identifier).toEqualTypeOf<"@inventory/probe/Role">()
expectTypeOf(
  $P.named("NotNegative", { description: "d", expected: "a count of zero or more" }).expected
).toEqualTypeOf<"a count of zero or more">()
expectTypeOf($P.named("ShelfFull", { description: "d", httpApiStatus: 409 }).httpApiStatus).toEqualTypeOf<409>()
const Zone = LiteralKit(["front", "back", "cold"]).pipe(
  $P.annotate("Zone", { description: "Where a shelf stands", examples: ["cold"] })
)
expectTypeOf(Zone.Enum.cold).toEqualTypeOf<"cold">()
expectTypeOf(S.String.pipe(S.brand("Code"), $P.annotate("Code", { description: "d" })).Type).toEqualTypeOf<
  string & Brand.Brand<"Code">
>()
expectTypeOf($P.annotate(S.String, "Word", { description: "d" }).Type).toEqualTypeOf<string>()
expectTypeOf(pipe(S.Finite, $P.annotate("Amount", { description: "d", examples: [1] })).Type).toEqualTypeOf<number>()
const Opaque = S.Struct({ a: S.String }).pipe($P.annotate("Inner", { description: "d" }))
expectTypeOf(Opaque.fields.a).toEqualTypeOf<S.String>()

// A union, a template with a hole, and each character that breaks a pointer, a component, a log line or a label.
declare const ab: "A" | "B"
declare const hole: `${string}Id`
// @ts-expect-error a union of names
$P.id(ab)
// @ts-expect-error a template with a hole
$P.id(hole)
// @ts-expect-error a tab
$P.id("A\tB")
// @ts-expect-error a carriage return
$P.id("A\rB")
// @ts-expect-error U+00A0
$P.id("A B")
// @ts-expect-error U+2028
$P.id("A B")
// @ts-expect-error a trailing space
$P.id("Role ")
// @ts-expect-error an emoji
$P.id("Role😀")
// @ts-expect-error a dot
$P.id("Shelf.Count")
// @ts-expect-error a "#"
$P.id("Shelf#1")
// @ts-expect-error a ":"
$P.id("Shelf:Count")
// @ts-expect-error a "~"
$P.id("Shelf~1")
// @ts-expect-error a small first letter
$P.id("role")
// @ts-expect-error a digit first
$P.id("9Lives")
// @ts-expect-error empty
$P.id("")
// @ts-expect-error a "/"
$P.id("A/B")

// A stray key in a record is refused, in both signatures of both verbs.
// @ts-expect-error a typo beside the description, named data-first
$P.named("Role", { description: "d", desciption: "e" })
// @ts-expect-error a typo beside the description, named data-last
$P.named({ description: "d", desciption: "e" })
// @ts-expect-error a typo, annotate data-first
$P.annotate(S.String, "Word", { description: "d", exmaples: ["x"] })
// @ts-expect-error a typo, annotate in a pipe where the schema is inferred late
S.String.pipe($P.annotate("Word", { description: "d", exmaples: ["x"] }))
// @ts-expect-error examples still checked against the schema, in a pipe
S.String.pipe($P.annotate("Word", { description: "d", examples: [1] }))
// @ts-expect-error an empty description
$P.named("Role", { description: "" })
// @ts-expect-error an empty description, annotate
$P.annotate(S.String, "Word", { description: "" })

// A class is refused by annotate: it takes its name from $I.id.
class Count extends S.Class<Count, { readonly brand: unique symbol }>($I.id("Count"))(
  { n: S.Int },
  { description: "d" }
) {}
class Op extends S.Opaque<Op, { readonly brand: unique symbol }>()(S.Struct({ a: S.String })) {}
// @ts-expect-error a class, data-first
$P.annotate(Count, "Count", { description: "d" })
// @ts-expect-error a class, in a pipe
Count.pipe($P.annotate("Count", { description: "d" }))
// @ts-expect-error an opaque class, in a pipe
Op.pipe($P.annotate("Op", { description: "d" }))

// A pipeable annotate kept in a const, with no schema in sight, refuses every schema instead of taking one as S.Top.
const loose = $P.annotate("Word", { description: "d" })
// @ts-expect-error applied later to a schema, the result would have been Annotated<S.Top>
loose(S.String)

// The package name: a union, "~" and a 215-character name (the 214-character one is in package-name.test-d.ts).
const long215 = "@a/bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"
expectTypeOf<Proposed.PackageNameProblem<"@inventory/probe">>().toEqualTypeOf<never>()
expectTypeOf<Proposed.PackageNameProblem<"@a/b" | "@c/d">>().toEqualTypeOf<
  "identity: the package name is one literal, not a union of several"
>()
expectTypeOf<Proposed.PackageNameProblem<"@a/b~c">>().toEqualTypeOf<"identity: npm refuses ~ in a new package name">()
expectTypeOf<Proposed.PackageNameProblem<typeof long215>>().toEqualTypeOf<
  "identity: npm allows at most 214 characters in a package name"
>()

// The receivers still take what the narrowed verbs make: a filter, a domain block, a factory's name.
export const notNegative = S.makeFilter((n: number) => n >= 0, $P.named("NotNegative", { description: "d" }))
export class Counted extends Domain.Event("Counted", { shelf: S.String }, $P.named("Counted", { description: "d" })) {}
export class CountOne extends Domain.Command(
  "CountOne",
  { input: { shelf: S.String }, events: [Counted] },
  $P.named("CountOne", { description: "d" })
) {}

/** The scenarios' factory, written against the narrowed types: it compiles the same way. */
export const makeLimit: {
  <const N extends string>(name: Proposed.Name<N>, max: number): (identity: Proposed.Composer) => Limit
  <const N extends string>(identity: Proposed.Composer, name: Proposed.Name<N>, max: number): Limit
} = dual(
  3,
  <const N extends string>(identity: Proposed.Composer, name: Proposed.Name<N>, max: number): Limit =>
    identity.annotate(S.Int.check(S.isBetween({ minimum: 0, maximum: max })), name, { description: "d" })
)
type Limit = Identity.Annotated<S.Int>
expectTypeOf(makeLimit($P, "ShelfLimit", 12)).toEqualTypeOf<Limit>()
// @ts-expect-error a bad name is refused at the factory's caller
makeLimit($P, "shelf limit", 12)
// @ts-expect-error and through its pipeable form
pipe($P, makeLimit("A|B", 12))

// `Identity.Annotation` written as a type alias fits every receiver; the interface fits none (factory.test-d.ts, 8).
type AnnotationAlias = { readonly identifier: Identity.Identifier; readonly description: string }
export const filterOf = (annotation: AnnotationAlias) => S.makeFilter((n: number) => n >= 0, annotation)
export const eventOf = (annotation: AnnotationAlias) => Domain.Event("Of", {}, annotation)
export const classOf = (annotation: AnnotationAlias) => S.Class<{ readonly n: number }>("Of")({ n: S.Int }, annotation)
