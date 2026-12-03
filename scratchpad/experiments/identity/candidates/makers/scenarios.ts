/**
 * The eight scenarios, written with the makers candidate for the made-up package `@inventory/probe`.
 *
 * @packageDocumentation
 */
import * as Domain from "@alchemy.run/domain"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"
import { LiteralKit } from "@beep/schema/LiteralKit"

import type * as Identity from "./Identity.ts"
import { $I } from "./internal/identity.ts"

// ---------------------------------------------------------------------------------------------------------------------
// 1. An S.Opaque class over a struct, the repository's dominant form
// ---------------------------------------------------------------------------------------------------------------------

/** A shelf of the store room. Maker form: the name once, as the maker's argument. */
export class Shelf extends $I.Opaque<Shelf, { readonly brand: unique symbol }>("Shelf")(
  S.Struct({
    code: S.String.pipe(S.annotateKey({ description: "The code painted on the shelf" })),
    capacity: S.Int.pipe(S.annotateKey({ description: "How many boxes it holds" }))
  }),
  { description: "A shelf of the store room" }
) {}

export declare namespace Shelf {
  export interface Encoded {
    readonly code: string
    readonly capacity: number
  }
}

/** The same declaration in the pipe form, which the candidate keeps legal: Effect's own `S.Opaque`, an annotator. */
export class Bin extends S.Opaque<Bin, { readonly brand: unique symbol }>()(
  S.Struct({
    shelf: S.String.pipe(S.annotateKey({ description: "The shelf the bin stands on" }))
  }).pipe($I.annotate("Bin", { description: "A bin on a shelf" }))
) {}

export declare namespace Bin {
  export interface Encoded {
    readonly shelf: string
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// 2. An S.Class with fields and annotations, and a subclass made with `.extend`
// ---------------------------------------------------------------------------------------------------------------------

/** One count of a shelf. */
export class Count extends $I.Class<Count, { readonly brand: unique symbol }>("Count")(
  {
    shelf: S.String.pipe(S.annotateKey({ description: "The shelf counted" })),
    counted: S.Int.pipe(S.annotateKey({ description: "How many boxes were on it" }))
  },
  { description: "One count of a shelf", examples: [] }
) {}

/** No maker wraps `.extend`, a method of the base class: the identifier comes from `$I.id`. */
export class SignedCount extends Count.extend<SignedCount>($I.id("SignedCount"))(
  { by: S.String.pipe(S.annotateKey({ description: "Who counted" })) },
  { title: "SignedCount", description: "A count with the name of who counted" }
) {}

// ---------------------------------------------------------------------------------------------------------------------
// 3. An S.TaggedError with one field
// ---------------------------------------------------------------------------------------------------------------------

/** The tag and the identifier from one name: tag `ShelfFull`, identifier `@inventory/probe/ShelfFull`. */
export class ShelfFull extends $I.TaggedError<ShelfFull, { readonly brand: unique symbol }>()(
  "ShelfFull",
  { shelf: S.String.pipe(S.annotateKey({ description: "The shelf that is full" })) },
  { description: "The shelf already holds as many boxes as it may" }
) {}

// ---------------------------------------------------------------------------------------------------------------------
// 4. A Context.Service, a Context.Reference and an HttpApiMiddleware.Service
// ---------------------------------------------------------------------------------------------------------------------

/** What the counter does. */
export interface CounterShape {
  readonly count: (shelf: string) => Effect.Effect<number>
}

/** Counts a shelf. Key `@inventory/probe/Counter`, kept as a literal type. */
export class Counter extends $I.Service<Counter, CounterShape>()("Counter") {}

/** Whether counts are logged. */
export const Verbose = $I.Reference<boolean>()("Verbose", { defaultValue: () => false })

/** Refuses a request to a full shelf. */
export class FullShelfGuard extends $I.Middleware<FullShelfGuard>()("FullShelfGuard", { error: ShelfFull }) {}

// ---------------------------------------------------------------------------------------------------------------------
// 5. Non-class schemas
// ---------------------------------------------------------------------------------------------------------------------

/** A shelf's code, branded. */
export const ShelfCode = S.String.pipe(
  S.brand("ShelfCode"),
  $I.annotate("ShelfCode", { description: "A shelf's code, as painted on it" })
)
export type ShelfCode = typeof ShelfCode.Type

/** Which side of the aisle; a LiteralKit whose statics survive the annotation. */
export const Side = LiteralKit(["left", "right"]).pipe($I.annotate("Side", { description: "Which side of the aisle" }))
export type Side = typeof Side.Type

const PlacementKind = LiteralKit(["floor", "rack"])

class OnFloor extends $I.Opaque<OnFloor, { readonly brand: unique symbol }>("OnFloor")(S.Struct({ kind: S.tag("floor") }), {
  description: "Stood on the floor"
}) {}

class OnRack extends $I.Opaque<OnRack, { readonly brand: unique symbol }>("OnRack")(
  S.Struct({
    kind: S.tag("rack"),
    level: S.Int.pipe(S.annotateKey({ description: "The rack's level, from the floor" }))
  }),
  { description: "Put on a rack" }
) {}

/** Where a box is; a tagged union whose statics survive the annotation. */
export const Placement = PlacementKind.mapMembers(() => Tuple.make(OnFloor, OnRack)).pipe(
  S.toTaggedUnion("kind"),
  $I.annotate("Placement", { description: "Where a box is put" })
)
export type Placement = typeof Placement.Type

/** A box that may hold boxes: a recursive class, its annotation a record the maker takes, so no pipe is involved. */
export class Box extends $I.Class<Box, { readonly brand: unique symbol }>("Box")(
  {
    label: S.String.pipe(S.annotateKey({ description: "The label on the box" })),
    inside: S.Array(S.suspend((): S.Codec<Box, Box.Encoded> => Box)).pipe(
      S.annotateKey({ description: "The boxes inside it" })
    )
  },
  { description: "A box, and the boxes inside it" }
) {}

export declare namespace Box {
  export interface Encoded {
    readonly label: string
    readonly inside: ReadonlyArray<Box.Encoded>
  }
}

/** A recursive non-class schema, annotated in the data-first form (the subject first, no pipe). */
export interface Crate {
  readonly label: string
  readonly crates: ReadonlyArray<Crate>
}
export const Crate: S.Codec<Crate> = $I.annotate(
  S.Struct({
    label: S.String.pipe(S.annotateKey({ description: "The label on the crate" })),
    crates: S.Array(S.suspend((): S.Codec<Crate> => Crate)).pipe(S.annotateKey({ description: "Crates inside it" }))
  }),
  "Crate",
  { description: "A crate, and the crates inside it" }
)

// ---------------------------------------------------------------------------------------------------------------------
// 6. A check that takes an annotation record
// ---------------------------------------------------------------------------------------------------------------------

/** A shelf label: one capital letter and digits. The check's record names the schema. */
export const ShelfLabel = S.String.check(
  S.isPattern(
    /^[A-Z][0-9]+$/,
    $I.annotation("ShelfLabel", { description: "A capital letter, then digits", expected: "a label such as A12" })
  )
)

/** An even count, with a filter of our own. */
export const EvenCount = S.Int.check(
  S.makeFilter((n: number) => n % 2 === 0, $I.annotation("EvenCount", { description: "A count that is even" }))
)

// ---------------------------------------------------------------------------------------------------------------------
// 7. @alchemy.run/domain blocks: names inline literals, annotations from the composer
// ---------------------------------------------------------------------------------------------------------------------

declare module "@alchemy.run/domain" {
  interface Annotations {
    /** The composer's identifier of the block, `<package>/<Name>`. */
    readonly identifier?: string
    /** The block's short name. */
    readonly title?: string
  }
}

export class Counted extends Domain.Event(
  "Counted",
  { shelf: S.String.pipe(S.annotateKey({ description: "The shelf counted" })) },
  $I.annotation("Counted", { description: "One more box was counted on a shelf" })
) {}

export class ShelfRefused extends Domain.Rejection(
  "ShelfRefused",
  {},
  $I.annotation("ShelfRefused", { description: "The shelf takes no more boxes", httpApiStatus: 409 })
) {}

export class CountOne extends Domain.Command(
  "CountOne",
  { input: { shelf: S.String }, events: [Counted], rejects: [ShelfRefused] },
  $I.annotation("CountOne", { description: "Count one more box on a shelf" })
) {}

export class ShelfTally extends Domain.Aggregate(
  "ShelfTally",
  {
    id: S.String,
    state: S.Struct({ counted: S.Int }),
    initial: { counted: 0 },
    invariants: { NeverNegative: (state) => state.counted >= 0 },
    transitions: { TheCountRisesByOne: ({ before, after }) => after.counted === before.counted + 1 },
    commands: [CountOne],
    keyOf: (command) => command.shelf,
    decide: { CountOne: Effect.fn(function* (_state, command) { return [Counted.make({ shelf: command.shelf })] }) },
    evolve: { Counted: (state) => ({ counted: state.counted + 1 }) }
  },
  $I.annotation("ShelfTally", { description: "A shelf and how many boxes were counted on it" })
) {}

// ---------------------------------------------------------------------------------------------------------------------
// 8. A factory given the ability to name things
// ---------------------------------------------------------------------------------------------------------------------

/**
 * A code schema for any package (letters, a hyphen, digits): it takes a `Namer`, never the whole composer, and names
 * the schema with it. Curried, so each call takes one value.
 */
export const codeOf = (namer: Identity.Namer) => (name: string) =>
  S.String.check(
    S.isPattern(/^[A-Z]+-[0-9]+$/, namer.annotation(name, { description: `A ${name}: letters, a hyphen, digits` }))
  )

/** The factory used with this package's composer. */
export const AisleCode = codeOf($I)("AisleCode")
