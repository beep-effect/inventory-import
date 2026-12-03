/**
 * The eight scenarios, written with the `free` candidate's API for the made-up package `@inventory/probe`.
 *
 * Two verbs only: `$I.id("Name")` where Effect wants a string, `$I.named("Name", { description })` where Effect or
 * the domain library wants a record. A class's own record is a plain `{ description }`: its identifier argument has
 * already written the identifier.
 *
 * @packageDocumentation
 */
import * as Domain from "@alchemy.run/domain"
import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as S from "effect/Schema"
import * as HttpApiMiddleware from "effect/http-api/HttpApiMiddleware"

import { LiteralKit } from "@beep/schema/LiteralKit"

import type * as Identity from "./Identity.ts"
import { $I } from "./internal/identity.ts"

// 1. S.Opaque over an annotated struct (the dominant form) ----------------------------------------------------------

export class Supplier extends S.Opaque<Supplier, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.NonEmptyString.pipe(S.annotateKey({ description: "Name on the supplier's invoices" })),
    codes: S.Array(S.NonEmptyString).pipe(S.annotateKey({ description: "Codes the supplier uses" }))
  }).annotate($I.named("Supplier", { description: "A company items are bought from" }))
) {}

// 2. S.Class with annotations, and a subclass made with `.extend` ----------------------------------------------------

export class Item extends S.Class<Item, { readonly brand: unique symbol }>($I.id("Item"))(
  {
    sku: S.NonEmptyString.pipe(S.annotateKey({ description: "The item's code" })),
    quantity: S.Int.pipe(S.annotateKey({ description: "How many are held" }))
  },
  { description: "One inventory item", examples: [] }
) {}

export class PricedItem extends Item.extend<PricedItem, { readonly brand: unique symbol }>($I.id("PricedItem"))(
  { cents: S.Int.pipe(S.annotateKey({ description: "Unit price in whole cents" })) },
  { description: "An item with its unit price" }
) {}

// 3. S.TaggedError with one field ------------------------------------------------------------------------------------

export class SupplierNotFound extends S.TaggedError<SupplierNotFound, { readonly brand: unique symbol }>(
  $I.id("SupplierNotFound")
)(
  "SupplierNotFound",
  { wanted: S.String.pipe(S.annotateKey({ description: "The name that was looked for" })) },
  { description: "No supplier has this name" }
) {}

// 4. Context.Service, Context.Reference, HttpApiMiddleware.Service ---------------------------------------------------

export interface SuppliersShape {
  readonly find: (name: string) => Effect.Effect<Supplier, SupplierNotFound>
}

export class Suppliers extends Context.Service<Suppliers, SuppliersShape>()($I.id("Suppliers")) {}

export const PageSize = Context.Reference<number>($I.id("PageSize"), { defaultValue: () => 50 })

export class Guard extends HttpApiMiddleware.Service<Guard>()($I.id("Guard"), { error: SupplierNotFound }) {}

// 5. Non-class schemas ---------------------------------------------------------------------------------------------

/** A branded string. The brand is a type-only name (Effect writes nothing for it at run time). */
export const Sku = S.NonEmptyString.pipe(S.brand("Sku")).annotate(
  $I.named("Sku", { description: "An item's code, as the catalogue writes it" })
)

/** A LiteralKit: `.annotate` is the kit's own and returns the kit, so `Enum`, `is` and `match` stay. */
export const Unit = LiteralKit(["each", "kg", "l"]).annotate(
  $I.named("Unit", { description: "How an item is counted" })
)

export class Cash extends S.TaggedClass<Cash, { readonly brand: unique symbol }>($I.id("Cash"))(
  "Cash",
  { cents: S.Int.pipe(S.annotateKey({ description: "Whole cents paid" })) },
  { description: "Paid in cash" }
) {}

export class Card extends S.TaggedClass<Card, { readonly brand: unique symbol }>($I.id("Card"))(
  "Card",
  { last4: S.String.pipe(S.annotateKey({ description: "The card's last four digits" })) },
  { description: "Paid by card" }
) {}

/**
 * A tagged union: annotated first, then made a tagged union. `S.toTaggedUnion` adds its statics to the schema it is
 * given and leaves the AST alone, so the identifier stays and nothing has to carry statics across a rebuild.
 */
export const Payment = S.Union([Cash, Card])
  .annotate($I.named("Payment", { description: "How an order was paid" }))
  .pipe(S.toTaggedUnion("_tag"))

/** The encoded side of a category, written out (SF: a recursive schema states both sides). */
export interface CategoryEncoded {
  readonly name: string
  readonly children: ReadonlyArray<CategoryEncoded>
}

/**
 * A recursive class. The class's own identifier argument names it and its record is plain, so nothing generic sits
 * between the class and its base for TypeScript to resolve: no TS2310 (DESIGN.md shows the pipe form that trips it).
 * It is an `S.Class`, not an `S.Opaque`: a branded `S.Opaque` cannot be the `S.Codec` its own `S.suspend` returns
 * (its `Rebuild.make` lacks the brand), whatever names it.
 */
export class Category extends S.Class<Category, { readonly brand: unique symbol }>($I.id("Category"))(
  {
    name: S.String.pipe(S.annotateKey({ description: "The category's name" })),
    children: S.Array(S.suspend((): S.Codec<Category, CategoryEncoded> => Category)).pipe(
      S.annotateKey({ description: "The categories under it" })
    )
  },
  { description: "A shelf category and the ones under it" }
) {}

// 6. A check that takes an annotation record -----------------------------------------------------------------------

export const isSkuShaped = S.isPattern(
  /^[A-Z]{3}-\d+$/,
  $I.named("SkuShaped", { description: "Three capitals, a hyphen and digits", expected: "a code such as SHH-9574" })
)

export const isWhole = S.makeFilter<number>(
  (n) => Number.isInteger(n),
  $I.named("Whole", { description: "A whole number" })
)

/** The schema's own annotation comes last: a check added after it would hold the identifier instead. */
export const SkuText = S.String.check(isSkuShaped).annotate(
  $I.named("SkuText", { description: "Text that has the shape of an item code" })
)

// 7. @alchemy.run/domain blocks ------------------------------------------------------------------------------------

const LIMIT = 3

export class Counted extends Domain.Event(
  "Counted",
  { shelf: S.String.pipe(S.annotateKey({ description: "The shelf counted on" })) },
  $I.named("Counted", { description: "One more was counted on a shelf" })
) {}

export class ShelfFull extends Domain.Rejection(
  "ShelfFull",
  {},
  $I.named("ShelfFull", { description: "The shelf already holds as many as it may", httpApiStatus: 409 })
) {}

export class CountOne extends Domain.Command(
  "CountOne",
  {
    input: { shelf: S.String },
    events: [Counted],
    rejects: [ShelfFull]
  },
  $I.named("CountOne", { description: "Count one more on a shelf" })
) {}

export class Shelf extends Domain.Aggregate(
  "Shelf",
  {
    id: S.String,
    state: S.Struct({ counted: S.Int }),
    initial: { counted: 0 },
    invariants: {
      NeverMoreThanTheLimit: (state) => state.counted >= 0 && state.counted <= LIMIT
    },
    transitions: {
      TheCountRisesByOne: ({ before, after }) => after.counted === before.counted + 1
    },
    commands: [CountOne],
    keyOf: (command) => command.shelf,
    decide: {
      CountOne: Effect.fn(function* (state, command) {
        if (state.counted >= LIMIT) return yield* ShelfFull.make({})
        return [Counted.make({ shelf: command.shelf })]
      })
    },
    evolve: {
      Counted: (state) => ({ counted: state.counted + 1 })
    }
  },
  $I.named("Shelf", { description: "A shelf and how many were counted on it" })
) {}

export class ProbeModel extends Domain.Model(
  "ProbeModel",
  {
    aggregates: [Shelf],
    sometimes: {
      AShelfCanBeCounted: (all) => A.some(all.Shelf, (shelf) => shelf.state.counted > 0)
    }
  },
  $I.named("ProbeModel", { description: "The shelves and their counts" })
) {}

// 8. A factory that is given a name -----------------------------------------------------------------------------------

/**
 * The preferred form: the factory takes the annotation record, made at the call with a literal name, so the law
 * reads the name where it is written. `Identity.Annotation` is the whole type the factory needs. Dual, its subject
 * (the row schema) first, as every function of two values is.
 */
export const pageOf: {
  (annotation: Identity.Annotation): <Row extends S.Top>(row: Row) => S.Struct<PageFields<Row>>
  <Row extends S.Top>(row: Row, annotation: Identity.Annotation): S.Struct<PageFields<Row>>
} = dual(
  2,
  <Row extends S.Top>(row: Row, annotation: Identity.Annotation): S.Struct<PageFields<Row>> =>
    S.Struct({
      rows: S.Array(row).pipe(S.annotateKey({ description: "The rows of this page" })),
      more: S.Boolean.pipe(S.annotateKey({ description: "Whether another page follows" }))
    }).annotate(annotation)
)

/** The fields of a page of rows. */
export type PageFields<Row extends S.Top> = { readonly rows: S.$Array<Row>; readonly more: S.Boolean }

export const SupplierPage = Supplier.pipe(pageOf($I.named("SupplierPage", { description: "One page of suppliers" })))

/**
 * When a factory must mint names of its own, it takes the composer, typed by the package it serves, and a name typed
 * with `Identity.Name`, so the name meets the same rule as one written at the call. The composer is the subject.
 */
export const pairOf: {
  <const N extends string>(
    name: Identity.Name<N>
  ): <P extends string>(identity: Identity.Composer<P>) => Pair<P, N>
  <P extends string, const N extends string>(identity: Identity.Composer<P>, name: Identity.Name<N>): Pair<P, N>
} = dual(
  2,
  <P extends string, const N extends string>(identity: Identity.Composer<P>, name: Identity.Name<N>): Pair<P, N> => ({
    key: identity.id(name),
    annotation: identity.named(name, { description: "A pair made by a factory" })
  })
)

/** What `pairOf` makes. */
export interface Pair<P extends string, N extends string> {
  readonly key: Identity.Identifier<P, N>
  readonly annotation: Identity.Named<P, N, { readonly description: "A pair made by a factory" }>
}

export const ShelfPair = pairOf($I, "ShelfPair")
