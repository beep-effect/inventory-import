/**
 * The eight scenarios of the identity exploration, written with the chosen design, three verbs on the composer:
 * Effect's (and `@alchemy.run/domain`'s) own constructors at every call, the composer minting only the identifier
 * (`id`), the annotation record (`named`) and the pipeable annotator (`annotate`) they take.
 *
 * @packageDocumentation
 */

import * as Domain from "@alchemy.run/domain"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as HttpApiMiddleware from "effect/http-api/HttpApiMiddleware"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import type * as Identity from "./Identity.ts"
import { $I } from "./internal/identity.ts"

// 1. An S.Opaque class over a struct, the repository's dominant form. Names: class, Self, annotate = 3.

/**
 * A shelf of the store and what is on it.
 *
 * @category models
 */
export class Shelf extends S.Opaque<Shelf, { readonly brand: unique symbol }>()(
  S.Struct({
    code: S.NonEmptyString.pipe(S.annotateKey({ description: "The code painted on the shelf" })),
    holds: S.Int.pipe(S.annotateKey({ description: "How many items the shelf holds" }))
  }).pipe($I.annotate("Shelf", { description: "A shelf of the store and what is on it" }))
) {}

/** `Shelf` on the wire. */
export declare namespace Shelf {
  export type Encoded = { readonly code: string; readonly holds: number }
}

// 2. An S.Class and a subclass by `.extend`. Names: class, Self, id = 3 each; the record carries no name.

/**
 * A count someone made of one shelf.
 *
 * @category models
 */
export class Count extends S.Class<Count, { readonly brand: unique symbol }>($I.id("Count"))(
  {
    shelf: S.NonEmptyString.pipe(S.annotateKey({ description: "The shelf counted" })),
    counted: S.Int.pipe(S.annotateKey({ description: "How many were found" }))
  },
  { description: "A count someone made of one shelf" }
) {}

/**
 * A count a second person checked.
 *
 * @category models
 */
export class CheckedCount extends Count.extend<CheckedCount>($I.id("CheckedCount"))(
  { checkedBy: S.NonEmptyString.pipe(S.annotateKey({ description: "Who checked it" })) },
  { description: "A count a second person checked" }
) {}

// 3. An S.TaggedError with one field. Names: class, Self, id, tag = 4; the law holds the tag to the class name and
//    the id to end with it.

/**
 * The shelf named in a count is not in the store.
 *
 * @category errors
 */
export class ShelfMissing extends S.TaggedError<ShelfMissing, { readonly brand: unique symbol }>(
  $I.id("ShelfMissing")
)(
  "ShelfMissing",
  { shelf: S.NonEmptyString.pipe(S.annotateKey({ description: "The code that matched no shelf" })) },
  { description: "The shelf named in a count is not in the store" }
) {}

// 4. A Context.Service, a Context.Reference and an HttpApiMiddleware.Service. Names: class, Self, id = 3; const, id
//    = 2 for the reference.

/** What the shelves service offers. */
export interface ShelvesShape {
  readonly find: (code: string) => Effect.Effect<Shelf, ShelfMissing>
}

/**
 * The store's shelves.
 *
 * @category services
 */
export class Shelves extends Context.Service<Shelves, ShelvesShape>()($I.id("Shelves")) {}

/**
 * Whether counts are logged as they are taken.
 *
 * @category references
 */
export const Verbose = Context.Reference<boolean>($I.id("Verbose"), { defaultValue: () => false })

/**
 * Refuses a request from outside the store, with `ShelfMissing` as its stand-in failure.
 *
 * @category middleware
 */
export class StoreOnly extends HttpApiMiddleware.Service<StoreOnly>()($I.id("StoreOnly"), { error: ShelfMissing }) {}

// 5. Non-class schemas. Names: const, annotate = 2.

/**
 * A shelf code as printed: three capitals, a hyphen and digits.
 *
 * @category schemas
 */
export const ShelfCode = S.String.pipe(S.brand("ShelfCode"), $I.annotate("ShelfCode", { description: "A shelf code" }))

/** A decoded shelf code. */
export type ShelfCode = typeof ShelfCode.Type

/**
 * Where a shelf stands in the store.
 *
 * @category schemas
 */
export const Zone = LiteralKit(["front", "back", "cold"]).pipe(
  $I.annotate("Zone", { description: "Where a shelf stands in the store", examples: ["cold"] })
)

/** One zone. */
export type Zone = typeof Zone.Type

class Empty extends S.Opaque<Empty, { readonly brand: unique symbol }>()(
  S.TaggedStruct("Empty", {}).pipe($I.annotate("Empty", { description: "Nothing is on the shelf" }))
) {}

class Stocked extends S.Opaque<Stocked, { readonly brand: unique symbol }>()(
  S.TaggedStruct("Stocked", {
    items: S.Int.pipe(S.annotateKey({ description: "How many items are on it" }))
  }).pipe($I.annotate("Stocked", { description: "Some items are on the shelf" }))
) {}

/**
 * What is on a shelf: nothing, or a number of items.
 *
 * @category schemas
 */
export const Stock = S.Union([Empty, Stocked]).pipe(
  S.toTaggedUnion("_tag"),
  $I.annotate("Stock", { description: "What is on a shelf: nothing, or a number of items" })
)

/** One stock. */
export type Stock = typeof Stock.Type

/**
 * A place of the store and the places inside it: a recursive class. Its base expression is Effect's own `S.Class`
 * with a plain record; the field keeps Effect's `S.annotateKey`. Tried under the repository's tsgo: the pipe form of
 * `$I.annotate` over a struct inside a recursive `S.Class` did not trip TS2310 either; where one does, the data-first
 * form `$I.annotate(schema, "Name", { description })` infers nothing from the class.
 *
 * @category models
 */
export class Place extends S.Class<Place, { readonly brand: unique symbol }>($I.id("Place"))(
  {
    name: S.NonEmptyString.pipe(S.annotateKey({ description: "The place's name" })),
    inside: S.Array(S.suspend((): S.Codec<Place, Place.Encoded> => Place)).pipe(
      S.annotateKey({ description: "The places inside it" })
    )
  },
  { description: "A place of the store and the places inside it" }
) {}

/** `Place` on the wire. */
export declare namespace Place {
  export type Encoded = { readonly name: string; readonly inside: ReadonlyArray<Place.Encoded> }
}

/** A note and the notes that answer it. */
export interface Thread {
  readonly text: string
  readonly replies: ReadonlyArray<Thread>
}

/** `Thread` on the wire. */
export declare namespace Thread {
  export type Encoded = { readonly text: string; readonly replies: ReadonlyArray<Thread.Encoded> }
}

/**
 * A note and the notes that answer it: a recursive non-class schema, annotated data-first, so nothing is inferred
 * through the pipe from the schema's own declared type.
 *
 * @category schemas
 */
export const Thread: S.Codec<Thread, Thread.Encoded> = $I.annotate(
  S.Struct({
    text: S.String.pipe(S.annotateKey({ description: "What the note says" })),
    replies: S.Array(S.suspend((): S.Codec<Thread, Thread.Encoded> => Thread)).pipe(
      S.annotateKey({ description: "The notes that answer it" })
    )
  }),
  "Thread",
  { description: "A note and the notes that answer it" }
)

// 6. A check takes a plain record and no name: Effect gives a check's identifier to every schema that ends with it,
//    so the schema is what is named (`ShelfCode`, above). Names: const = 1.

/**
 * A count is never below zero.
 *
 * @category checks
 */
export const notNegative = S.makeFilter(
  (n: number) => n >= 0,
  { description: "A count is never below zero", expected: "a count of zero or more" }
)

/**
 * A shelf code's printed form.
 *
 * @category checks
 */
export const shelfCodeForm = S.isPattern(
  /^[A-Z]{3}-\d+$/,
  { description: "Three capitals, a hyphen and digits" }
)

/**
 * A count as entered: a whole number, checked.
 *
 * @category schemas
 */
export const Counted = S.Int.check(notNegative).pipe($I.annotate("Counted", { description: "A count as entered" }))

// 7. `@alchemy.run/domain` blocks. Names: class, literal name, annotation = 3; the library forces the literal.

/**
 * One more was counted on a shelf.
 *
 * @category events
 */
export class OneCounted extends Domain.Event(
  "OneCounted",
  { shelf: S.String },
  $I.named("OneCounted", { description: "One more was counted on a shelf" })
) {}

/**
 * The shelf already holds as many as it may.
 *
 * @category rejections
 */
export class ShelfFull extends Domain.Rejection(
  "ShelfFull",
  {},
  $I.named("ShelfFull", { description: "The shelf already holds as many as it may", httpApiStatus: 409 })
) {}

/**
 * Count one more on a shelf.
 *
 * @category commands
 */
export class CountOne extends Domain.Command(
  "CountOne",
  { input: { shelf: S.String }, events: [OneCounted], rejects: [ShelfFull] },
  $I.named("CountOne", { description: "Count one more on a shelf" })
) {}

const LIMIT = 3

/**
 * A shelf and how many were counted on it.
 *
 * @category aggregates
 */
export class Tally extends Domain.Aggregate(
  "Tally",
  {
    id: S.String,
    state: S.Struct({ counted: S.Int }),
    initial: { counted: 0 },
    invariants: {
      NeverMoreThanTheLimit: (state) => state.counted >= 0 && state.counted <= LIMIT
    },
    commands: [CountOne],
    keyOf: (command) => command.shelf,
    decide: {
      CountOne: Effect.fn(function* (state, command) {
        if (state.counted >= LIMIT) return yield* ShelfFull.make({})
        return [OneCounted.make({ shelf: command.shelf })]
      })
    },
    evolve: {
      OneCounted: (state) => ({ counted: state.counted + 1 })
    }
  },
  $I.named("Tally", { description: "A shelf and how many were counted on it" })
) {}

// 8. A factory handed "the ability to name things": the composer's own type, with no argument. The name is still a
//    literal at the call, so the law reads `makeLimit($I, "<Name>", ...)` as it reads `$I.annotate("<Name>", ...)`:
//    a call whose first argument is the package's `$I` and whose second is a literal names the const it is bound to.

/**
 * A whole number from 0 to `max`, named by the caller's composer. Dual, as every function of two values or more:
 * `makeLimit($I, "ShelfLimit", 12)` or `pipe($I, makeLimit("ShelfLimit", 12))`.
 *
 * @category constructors
 */
export const makeLimit: {
  <const N extends string>(name: Identity.Name<N>, max: number): (identity: Identity.Composer) => Limit
  <const N extends string>(identity: Identity.Composer, name: Identity.Name<N>, max: number): Limit
} = dual(
  3,
  // The name stays `Identity.Name<N>` all the way down: a plain `string` is refused by the composer, so a factory
  // cannot hand on a name that no call site wrote as a literal.
  <const N extends string>(identity: Identity.Composer, name: Identity.Name<N>, max: number): Limit =>
    identity.annotate(S.Int.check(S.isBetween({ minimum: 0, maximum: max })), name, {
      description: `A whole number from 0 to ${max}`
    })
)

/** What `makeLimit` builds. */
export type Limit = Identity.Annotated<S.Int>

/**
 * At most twelve on one shelf.
 *
 * @category schemas
 */
export const ShelfLimit = makeLimit($I, "ShelfLimit", 12)
