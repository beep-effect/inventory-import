/**
 * The eight scenarios, written with the name-first API for the made-up package `@inventory/probe`. Each declaration
 * writes its name in the fewest places that stay readable: the class name and its `Self` argument (TypeScript's),
 * and one `$I("Name")`. A tagged error and a domain block also write their tag, which is stored and sent, as an
 * inline literal.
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

// ---------------------------------------------------------------------------------------------------------------------
// 1. S.Opaque over a struct: the repository's dominant form. Opaque takes no name, so the annotator alone is enough.
// ---------------------------------------------------------------------------------------------------------------------

/**
 * A place on a shelf where items are kept.
 *
 * @category schemas
 */
export class Bin extends S.Opaque<Bin, { readonly brand: unique symbol }>()(
  S.Struct({
    code: S.NonEmptyString.pipe(S.annotateKey({ description: "The code printed on the bin's label" })),
    capacity: S.Int.pipe(S.annotateKey({ description: "How many items the bin holds at most" }))
  }).pipe($I("Bin").annotate({ description: "A place on a shelf where items are kept" }))
) {}

/** @category models */
export declare namespace Bin {
  export type Encoded = { readonly code: string; readonly capacity: number }
}

// ---------------------------------------------------------------------------------------------------------------------
// 2. S.Class and a subclass made with `.extend`. The identifier argument already sets the AST identifier, so the
//    record needs only the description; `annotations` adds the title as well.
// ---------------------------------------------------------------------------------------------------------------------

/**
 * Someone who supplies items.
 *
 * @category schemas
 */
export class Supplier extends S.Class<Supplier, { readonly brand: unique symbol }>($I("Supplier").id)(
  {
    name: S.NonEmptyString.pipe(S.annotateKey({ description: "The name on the supplier's invoices" }))
  },
  { description: "A company items are bought from" }
) {}

/**
 * A supplier we have a contract with.
 *
 * @category schemas
 */
export class ContractedSupplier extends Supplier.extend<ContractedSupplier>($I("ContractedSupplier").id)(
  {
    contract: S.NonEmptyString.pipe(S.annotateKey({ description: "The contract's number" }))
  },
  $I("ContractedSupplier").annotations({ description: "A supplier with a signed contract" })
) {}

// ---------------------------------------------------------------------------------------------------------------------
// 3. S.TaggedError with one field. The tag is the wire name and stays an inline literal; the identifier is the path.
// ---------------------------------------------------------------------------------------------------------------------

/**
 * The store could not be reached.
 *
 * @category errors
 */
export class StorageUnavailable extends S.TaggedError<StorageUnavailable, { readonly brand: unique symbol }>(
  $I("StorageUnavailable").id
)(
  "StorageUnavailable",
  { reason: S.String.pipe(S.annotateKey({ description: "What went wrong, in words for the person" })) },
  { description: "The store could not be reached", httpApiStatus: 503 }
) {}

// ---------------------------------------------------------------------------------------------------------------------
// 4. Context.Service, Context.Reference, HttpApiMiddleware.Service. The key keeps its literal type.
// ---------------------------------------------------------------------------------------------------------------------

/** What `Shelves` offers. */
export interface ShelvesShape {
  readonly count: (code: string) => Effect.Effect<number>
}

/**
 * The shelves and how many items each holds.
 *
 * @category services
 */
export class Shelves extends Context.Service<Shelves, ShelvesShape>()($I("Shelves").id) {}

/**
 * Whether the probe speaks at length; off unless provided.
 *
 * @category references
 */
export const Verbose = Context.Reference<boolean>($I("Verbose").id, { defaultValue: () => false })

/**
 * Checks the caller before an endpoint runs.
 *
 * @category middleware
 */
export class Gate extends HttpApiMiddleware.Service<Gate>()($I("Gate").id, { error: StorageUnavailable }) {}

// ---------------------------------------------------------------------------------------------------------------------
// 5. Non-class schemas: a brand, a LiteralKit, a tagged union, and a recursive class.
// ---------------------------------------------------------------------------------------------------------------------

/**
 * A stock-keeping code.
 *
 * @category schemas
 */
export const Sku = S.NonEmptyString.pipe(
  S.brand("Sku"),
  $I("Sku").annotate({ description: "A stock-keeping code, as printed on the item" })
)

/** @category models */
export type Sku = typeof Sku.Type

/** @category models */
export declare namespace Sku {
  export type Encoded = string
}

/**
 * How an item is counted.
 *
 * @category schemas
 */
export const Unit = LiteralKit(["each", "box", "pallet"]).pipe(
  $I("Unit").annotate({ description: "How an item is counted", examples: ["box"] })
)

/** @category models */
export type Unit = typeof Unit.Type

/** @category models */
export declare namespace Unit {
  export type Encoded = "each" | "box" | "pallet"
}

/**
 * Where an item is: on a shelf, or on its way.
 *
 * @category schemas
 */
export const Whereabouts = S.Union([
  S.TaggedStruct("OnShelf", { bin: S.String }),
  S.TaggedStruct("InTransit", { carrier: S.String })
]).pipe(S.toTaggedUnion("_tag"), $I("Whereabouts").annotate({ description: "Where an item is" }))

/** @category models */
export type Whereabouts = typeof Whereabouts.Type

/** @category models */
export declare namespace Whereabouts {
  export type Encoded =
    | { readonly _tag: "OnShelf"; readonly bin: string }
    | { readonly _tag: "InTransit"; readonly carrier: string }
}

/**
 * A folder of bins, holding folders of its own: a recursive class. Its member is suspended with its type written
 * (`(): S.Codec<Folder, Folder.Encoded> => Folder`), as the house rule says. Tried in this folder (DESIGN.md, section
 * 6): with that typed suspend, the pipe form `S.Struct({...}).pipe($I("Folder").annotate({...}))` compiles too, so
 * TS2310 did not come back; an untyped `S.suspend(() => Folder)` fails with TS2506 in every form, the annotator's or
 * not. The class is annotated in its second argument all the same, because a struct annotated before it is handed
 * to `S.Class` keeps its annotation on the struct, under the class, where `resolveDescription(Folder.ast)` does not
 * find it (tried: it reads `undefined`). The identifier is the argument's, so a bare record is enough.
 *
 * @category schemas
 */
export class Folder extends S.Class<Folder, { readonly brand: unique symbol }>($I("Folder").id)(
  {
    label: S.String.pipe(S.annotateKey({ description: "The folder's label" })),
    folders: S.Array(S.suspend((): S.Codec<Folder, Folder.Encoded> => Folder)).pipe(
      S.annotateKey({ description: "The folders inside this one" })
    )
  },
  { description: "A folder of bins, holding folders of its own" }
) {}

/** @category models */
export declare namespace Folder {
  export type Encoded = { readonly label: string; readonly folders: ReadonlyArray<Folder.Encoded> }
}

// ---------------------------------------------------------------------------------------------------------------------
// 6. A check that takes an annotation record.
// ---------------------------------------------------------------------------------------------------------------------

/**
 * A bin code: two capitals, a dash and three digits.
 *
 * @category schemas
 */
export const BinCode = S.String.check(
  S.isPattern(/^[A-Z]{2}-\d{3}$/, $I("BinCode").annotations({ description: "Two capitals, a dash, three digits" }))
)

/**
 * An even count, as pairs are packed.
 *
 * @category schemas
 */
export const EvenCount = S.Int.check(
  S.makeFilter((n: number) => n % 2 === 0, $I("EvenCount").annotations({ description: "A count packed in pairs" }))
)

// ---------------------------------------------------------------------------------------------------------------------
// 7. @alchemy.run/domain blocks: the name stays an inline literal, the first argument of the library's own maker;
//    the annotation comes from the name.
// ---------------------------------------------------------------------------------------------------------------------

/**
 * One more was counted on a shelf.
 *
 * @category events
 */
export class Counted extends Domain.Event(
  "Counted",
  { shelf: S.String },
  $I("Counted").annotations({ description: "One more was counted on a shelf" })
) {}

/**
 * The shelf already holds as many as it may.
 *
 * @category rejections
 */
export class ShelfFull extends Domain.Rejection(
  "ShelfFull",
  {},
  $I("ShelfFull").annotations({ description: "The shelf already holds as many as it may", httpApiStatus: 409 })
) {}

/**
 * Count one more on a shelf.
 *
 * @category commands
 */
export class CountOne extends Domain.Command(
  "CountOne",
  { input: { shelf: S.String }, events: [Counted], rejects: [ShelfFull] },
  $I("CountOne").annotations({ description: "Count one more on a shelf" })
) {}

const LIMIT = 3

/**
 * A shelf and how many were counted on it.
 *
 * @category aggregates
 */
export class Shelf extends Domain.Aggregate(
  "Shelf",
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
        return [Counted.make({ shelf: command.shelf })]
      })
    },
    evolve: {
      Counted: (state) => ({ counted: state.counted + 1 })
    }
  },
  $I("Shelf").annotations({ description: "A shelf and how many were counted on it" })
) {}

// ---------------------------------------------------------------------------------------------------------------------
// 8. A factory that receives the ability to name things. The smallest type is one `Name`: the caller writes the
//    literal at the call, where the law can read it, and the factory cannot mint a second identifier behind it.
// ---------------------------------------------------------------------------------------------------------------------

/**
 * A page of some schema's values, annotated with the name it is given. Subject first, pipeable.
 *
 * @category constructors
 */
export const Paged: {
  <Item extends S.Top>(item: Item, name: Identity.Name): S.Struct<{
    readonly items: S.$Array<Item>
    readonly more: S.Boolean
  }>
  (name: Identity.Name): <Item extends S.Top>(item: Item) => S.Struct<{
    readonly items: S.$Array<Item>
    readonly more: S.Boolean
  }>
} = dual(2, <Item extends S.Top>(item: Item, name: Identity.Name) =>
  S.Struct({
    items: S.Array(item).pipe(S.annotateKey({ description: "The values on this page" })),
    more: S.Boolean.pipe(S.annotateKey({ description: "Whether another page follows" }))
  }).pipe(name.annotate({ description: "One page of values" }))
)

/**
 * A page of bins.
 *
 * @category schemas
 */
export const PagedBins = Paged(Bin, $I("PagedBins"))

/**
 * A page of units, made in a pipe.
 *
 * @category schemas
 */
export const PagedUnits = Unit.pipe(Paged($I("PagedUnits")))

/**
 * When a factory must choose several names itself, it takes the namer: here, a pair of a schema and its list.
 *
 * @category constructors
 */
export const listOf = <P extends string>(namer: Identity.Namer<P>) => ({
  Item: S.String.pipe(namer("ListItem").annotate({ description: "One entry of a list" })),
  List: S.Array(S.String).pipe(namer("List").annotate({ description: "Entries in order" }))
})
