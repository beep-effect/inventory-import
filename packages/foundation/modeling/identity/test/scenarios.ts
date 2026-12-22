/**
 * The scenarios of the identity exploration that need only Effect, written with the three verbs of the composer:
 * Effect's own constructors at every call, the composer minting only the identifier (`id`), the record (`named`) and
 * the pipeable annotator (`annotate`) they take. The scenarios with `LiteralKit` or a `@alchemy.run/domain` block are
 * tests of `@inventory/usage-domain`, which already depends on both.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import type * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as S from "effect/Schema"
import * as HttpApiMiddleware from "effect/http-api/HttpApiMiddleware"

import type * as Identity from "@beep/identity/Identity"

import { $I } from "./probe.ts"

// 1. An S.Opaque class over a struct, the repository's dominant form.

/**
 * A shelf of the store and what is on it
 *
 * @see {@link Shelf.Encoded} for the input fields `code` and `holds`
 * @category models
 */
export class Shelf extends S.Opaque<Shelf, { readonly brand: unique symbol }>()(
  S.Struct({
    code: S.NonEmptyString.pipe(S.annotateKey({ description: "The code painted on the shelf" })),
    holds: S.Int.pipe(S.annotateKey({ description: "How many items the shelf holds" }))
  }).pipe($I.annotate("Shelf", { description: "A shelf of the store and what is on it" }))
) {
  static readonly is = S.is(Shelf)
}

/** `Shelf` on the wire. */
export declare namespace Shelf {
  /**
   * The input representation of `Shelf`.
   *
   * @see {@link Shelf} for the schema that checks the input fields `code` and `holds`
   * @category models
   */
  export interface Encoded {
    readonly code: string
    readonly holds: number
  }
}

// 2. An S.Class and a subclass by `.extend`; the record carries no name.

/**
 * A count someone made of one shelf
 *
 * @see {@link Count.Encoded} for the input fields `shelf` and `counted`
 * @category models
 */
export class Count extends S.Class<Count, { readonly brand: unique symbol }>($I.id("Count"))(
  {
    shelf: S.NonEmptyString.pipe(S.annotateKey({ description: "The shelf counted" })),
    counted: S.Int.pipe(S.annotateKey({ description: "How many were found" }))
  },
  { description: "A count someone made of one shelf" }
) {
  static readonly is = S.is(Count)
}

/** `Count` on the wire. */
export declare namespace Count {
  /**
   * The input representation of `Count`.
   *
   * @see {@link Count} for the schema that checks the input fields `shelf` and `counted`
   * @category models
   */
  export interface Encoded {
    readonly shelf: string
    readonly counted: number
  }
}

/**
 * A count a second person checked.
 *
 * **Details**
 *
 * The `shelf` and `counted` fields come from {@link Count}.
 *
 * @see {@link CheckedCount.Encoded} for the input fields `shelf`, `counted` and `checkedBy`
 * @category models
 */
export class CheckedCount extends Count.extend<CheckedCount>($I.id("CheckedCount"))(
  { checkedBy: S.NonEmptyString.pipe(S.annotateKey({ description: "Who checked it" })) },
  { description: "A count a second person checked" }
) {
  static readonly is = S.is(CheckedCount)
}

/** `CheckedCount` on the wire. */
export declare namespace CheckedCount {
  /**
   * The input representation of `CheckedCount`.
   *
   * @see {@link CheckedCount} for the schema that checks the input fields `shelf`, `counted` and `checkedBy`
   * @category models
   */
  export interface Encoded {
    readonly shelf: string
    readonly counted: number
    readonly checkedBy: string
  }
}

// 3. An S.TaggedError with one field: the tag is the class's name, the identifier ends with it.

/**
 * The shelf named in a count is not in the store
 *
 * @see {@link ShelfMissing.Encoded} for the `ShelfMissing` record
 * @category errors
 */
export class ShelfMissing extends S.TaggedError<ShelfMissing, { readonly brand: unique symbol }>($I.id("ShelfMissing"))(
  "ShelfMissing",
  { shelf: S.NonEmptyString.pipe(S.annotateKey({ description: "The code that matched no shelf" })) },
  { description: "The shelf named in a count is not in the store" }
) {
  static readonly is = S.is(ShelfMissing)
}

/** `ShelfMissing` on the wire. */
export declare namespace ShelfMissing {
  /**
   * The input representation of `ShelfMissing`.
   *
   * @see {@link ShelfMissing} for the schema that checks the `ShelfMissing` record
   * @category models
   */
  export interface Encoded {
    readonly _tag: "ShelfMissing"
    readonly shelf: string
  }
}

// 4. A Context.Service, a Context.Reference and an HttpApiMiddleware.Service.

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

// 5. Schemas that are not classes.

/**
 * A shelf code
 *
 * **Details**
 *
 * as printed: three capitals, a hyphen and digits.
 *
 * @see {@link ShelfCode.Encoded} for the shelf code supplied as a string
 * @category schemas
 */
export const ShelfCode = S.String.pipe(S.brand("ShelfCode"), $I.annotate("ShelfCode", { description: "A shelf code" }))

/** A decoded shelf code. */
export type ShelfCode = typeof ShelfCode.Type

/** `ShelfCode` on the wire. */
export declare namespace ShelfCode {
  /**
   * The input representation of `ShelfCode`.
   *
   * @see {@link ShelfCode} for the schema that checks the shelf code supplied as a string
   * @category models
   */
  export type Encoded = string
}

class Empty extends S.Opaque<Empty, { readonly brand: unique symbol }>()(
  S.TaggedStruct("Empty", {}).pipe($I.annotate("Empty", { description: "Nothing is on the shelf" }))
) {}

class Stocked extends S.Opaque<Stocked, { readonly brand: unique symbol }>()(
  S.TaggedStruct("Stocked", {
    items: S.Int.pipe(S.annotateKey({ description: "How many items are on it" }))
  }).pipe($I.annotate("Stocked", { description: "Some items are on the shelf" }))
) {}

/**
 * What is on a shelf: nothing, or a number of items
 *
 * @see {@link Stock.Encoded} for the cases tagged `Empty` and `Stocked`
 * @category schemas
 */
export const Stock = S.Union([Empty, Stocked]).pipe(
  S.toTaggedUnion("_tag"),
  $I.annotate("Stock", { description: "What is on a shelf: nothing, or a number of items" })
)

/** One stock. */
export type Stock = typeof Stock.Type

/** `Stock` on the wire. */
export declare namespace Stock {
  /**
   * The input representation of `Stock`.
   *
   * @see {@link Stock} for the schema that checks the cases tagged `Empty` and `Stocked`
   * @category models
   */
  export type Encoded = { readonly _tag: "Empty" } | { readonly _tag: "Stocked"; readonly items: number }
}

/**
 * A place of the store and the places inside it
 *
 * **Details**
 *
 * The recursive class uses Effect’s `S.Class` with a plain record. The field keeps its `S.annotateKey`
 * annotation.
 *
 * @see {@link Place.Encoded} for the input fields `name` and `inside`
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
) {
  static readonly decodeEffect = S.decodeEffect(Place)
}

/** `Place` on the wire. */
export declare namespace Place {
  /**
   * The input representation of `Place`.
   *
   * @see {@link Place} for the schema that checks the input fields `name` and `inside`
   * @category models
   */
  export interface Encoded {
    readonly name: string
    readonly inside: ReadonlyArray<Place.Encoded>
  }
}

/** A note and the notes that answer it, as decoded: declared ahead, since the schema refers to itself. */
export interface ThreadNode {
  readonly text: string
  readonly replies: ReadonlyArray<ThreadNode>
}

/**
 * A note and the notes that answer it
 *
 * **Details**
 *
 * The recursive schema uses a data-first annotation so inference does not depend on its own declared type.
 *
 * @see {@link Thread.Encoded} for the input fields `text` and `replies`
 * @see {@link ThreadNode} for the decoded node and its recursive replies
 * @category schemas
 */
export const Thread: S.Codec<ThreadNode, Thread.Encoded> = $I.annotate(
  S.Struct({
    text: S.String.pipe(S.annotateKey({ description: "What the note says" })),
    replies: S.Array(S.suspend((): S.Codec<ThreadNode, Thread.Encoded> => Thread)).pipe(
      S.annotateKey({ description: "The notes that answer it" })
    )
  }),
  "Thread",
  { description: "A note and the notes that answer it" }
)

/** A decoded thread. */
export type Thread = typeof Thread.Type

/** `Thread` on the wire. */
export declare namespace Thread {
  /**
   * The input representation of `Thread`.
   *
   * @see {@link Thread} for the schema that checks the input fields `text` and `replies`
   * @category models
   */
  export interface Encoded {
    readonly text: string
    readonly replies: ReadonlyArray<Thread.Encoded>
  }
}

// 6. A check takes a plain record and no name: Effect gives a check's identifier to every schema that ends with it,
//    so the schema is what is named.

/**
 * A count is never below zero.
 *
 * @category checks
 */
export const notNegative = S.makeFilter((n: number) => n >= 0, {
  description: "A count is never below zero",
  expected: "a count of zero or more"
})

/**
 * A shelf code's printed form.
 *
 * @category checks
 */
export const shelfCodeForm = S.isPattern(/^[A-Z]{3}-\d+$/, { description: "Three capitals, a hyphen and digits" })

/**
 * A count as entered
 *
 * **Details**
 *
 * The integer check is followed by {@link notNegative}, which rejects counts below zero.
 *
 * @see {@link Counted.Encoded} for the numeric input before validation
 * @category schemas
 */
export const Counted = S.Int.check(notNegative).pipe($I.annotate("Counted", { description: "A count as entered" }))

/** A decoded count. */
export type Counted = typeof Counted.Type

/** `Counted` on the wire. */
export declare namespace Counted {
  /**
   * The input representation of `Counted`.
   *
   * @see {@link Counted} for the schema that checks the counted supplied as a number
   * @category models
   */
  export type Encoded = number
}

// 8. A factory handed the composer: the name is still a literal at the call, so the law reads
//    `makeLimit($I, "<Name>", ...)` as it reads `$I.annotate("<Name>", ...)`.

/** What `makeLimit` builds. */
export type Limit = Identity.Annotated<S.Int>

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

/**
 * At most twelve on one shelf.
 *
 * @see {@link ShelfLimit.Encoded} for the shelf limit supplied as a number
 * @see {@link makeLimit} for how the factory applies the upper bound passed here as 12
 * @category schemas
 */
export const ShelfLimit = makeLimit($I, "ShelfLimit", 12)

/** A decoded shelf limit. */
export type ShelfLimit = typeof ShelfLimit.Type

/** `ShelfLimit` on the wire. */
export declare namespace ShelfLimit {
  /**
   * The input representation of `ShelfLimit`.
   *
   * @see {@link ShelfLimit} for the schema that checks the shelf limit supplied as a number
   * @category models
   */
  export type Encoded = number
}
