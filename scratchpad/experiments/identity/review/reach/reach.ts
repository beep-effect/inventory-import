/**
 * The reach review: every naming API of the repository that the decisions put in the identity law's scope, written
 * with the three verbs, plus the places where the verbs fit the type but the value they make would move something
 * stored, a wire name or a tag. Each declaration here type-checks; what it does at run time is held in
 * `reach.test.ts`, and REACH.md says which of them are holes.
 *
 * @packageDocumentation
 */
import * as Domain from "@alchemy.run/domain"
import * as Data from "effect/Data"
import * as RpcMiddleware from "effect/rpc/RpcMiddleware"
import * as S from "effect/Schema"
import * as Model from "effect/schema/Model"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"

// ---------------------------------------------------------------------------------------------------------------
// In scope and nameable: the class forms research 07 lists beside S.Class and S.TaggedError.
// ---------------------------------------------------------------------------------------------------------------

/**
 * A row as the store keeps it: `Model.Class` takes its identifier as `S.Class` does (`VariantSchema.ts:527`).
 *
 * @category models
 */
export class Ledger extends Model.Class<Ledger>($I.id("Ledger"))(
  { note: S.String.pipe(S.annotateKey({ description: "What the line says" })) },
  { description: "A row as the store keeps it" }
) {}

/**
 * A tagged class: its identifier is optional and defaults to the tag (`Schema.ts:17772`), so leaving `$I.id` out
 * compiles, as it does on `S.TaggedError`.
 *
 * @category models
 */
export class Moved extends S.TaggedClass<Moved, { readonly brand: unique symbol }>($I.id("Moved"))(
  "Moved",
  { to: S.String.pipe(S.annotateKey({ description: "Where it went" })) },
  { description: "Something was moved" }
) {}

/**
 * An untagged error class: the identifier is required by Effect (`Schema.ts:17831`).
 *
 * @category errors
 */
export class Jammed extends S.Error<Jammed, { readonly brand: unique symbol }>($I.id("Jammed"))(
  { door: S.String.pipe(S.annotateKey({ description: "Which door" })) },
  { description: "A door would not open" }
) {}

/**
 * An RPC middleware: a `Context.Service` under the hood (`rpc/RpcMiddleware.ts:334`), with a second key
 * `<id>/Client` that Effect writes itself.
 *
 * @category middleware
 */
export class Signed extends RpcMiddleware.Service<Signed>()($I.id("Signed")) {}

// ---------------------------------------------------------------------------------------------------------------
// Two verbs fit one API: `S.declare` takes a record, and its result is a plain schema.
// ---------------------------------------------------------------------------------------------------------------

const isCents = (u: unknown): u is bigint => typeof u === "bigint"

/**
 * Whole cents, declared with the record form: `named` in `S.declare`'s annotation position (`Schema.ts:590`).
 *
 * @category schemas
 */
export const CentsByRecord = S.declare(isCents, $I.named("CentsByRecord", { description: "Whole cents" }))

/**
 * The same declared schema, named through the pipe: `annotate` fits too. The law must pick one of the two.
 *
 * @category schemas
 */
export const CentsByPipe = S.declare(isCents).pipe($I.annotate("CentsByPipe", { description: "Whole cents" }))

// ---------------------------------------------------------------------------------------------------------------
// Checks: `named` fits every Effect check that takes `Annotations.Filter`.
// ---------------------------------------------------------------------------------------------------------------

/**
 * A count between 0 and 99: `S.isBetween` takes the record as its second argument (`Schema.ts:7901`).
 *
 * @category checks
 */
export const underAHundred = S.isBetween(
  { minimum: 0, maximum: 99 },
  $I.named("UnderAHundred", { description: "A count from 0 to 99" })
)

// ---------------------------------------------------------------------------------------------------------------
// Fits the type, out of scope by what it does: the name is a tag, a brand or a travelling key.
// ---------------------------------------------------------------------------------------------------------------

/**
 * A brand written with `id`: `S.brand` takes any single literal (`Schema.ts:5370`), and the brand is a type only.
 *
 * @category schemas
 */
export const Sku = S.String.pipe(S.brand($I.id("Sku")), $I.annotate("Sku", { description: "A stock-keeping unit" }))

/** The person acting, as the model's request context carries it. */
const Acting = S.Struct({ memberId: S.String.pipe(S.annotateKey({ description: "Who is acting" })) }).pipe(
  $I.annotate("Acting", { description: "The person acting" })
)

/**
 * A request context keyed by the composer: `Domain.RequestContext` takes a `Context.Service` key
 * (`RequestContext.ts:66`). The value lands in every command's `SendMeta.context`, keyed by this string.
 *
 * @category request contexts
 */
export class CurrentActor extends Domain.RequestContext<CurrentActor>()($I.id("CurrentActor"), Acting) {}

/**
 * A `Data.TaggedClass` given the composer's identifier: it is the `_tag` (`Data.ts:94`), so the tag becomes
 * `@inventory/probe/OpEnvReferences`. `packages/infra/src/OpReferences.stack.ts:104` writes one by hand today.
 *
 * @category models
 */
export class OpEnvReferences extends Data.TaggedClass($I.id("OpEnvReferences"))<{ readonly file: string }> {}

/**
 * A tagged error whose TAG was given `id` by mistake: it compiles, and `_tag` becomes the whole identifier.
 *
 * @category errors
 */
export class TagFromId extends S.TaggedError<TagFromId, { readonly brand: unique symbol }>($I.id("TagFromId"))(
  $I.id("TagFromId"),
  {},
  { description: "A tag given the identifier by mistake" }
) {}

// ---------------------------------------------------------------------------------------------------------------
// The module-namespace convention: `Item.state.ts`, `Row.state.ts`, `Group.state.ts` and `Import.state.ts` each
// export `State`, read as `ItemState.State`. The verbs can name it; the law ("the name equals the const", "a name is
// given once in a package") cannot accept either way of writing it.
// ---------------------------------------------------------------------------------------------------------------

/**
 * Written as the module convention wants: the const is `State`, the name says which state. The type takes it; the
 * law's equality rule refuses it (`ItemState` is not `State`).
 *
 * @category schemas
 */
export const State = LiteralKit(["kept", "removed"]).pipe($I.annotate("ItemState", { description: "An item's state" }))

/**
 * A class's record handed `named` instead of a plain `{ description }`: Effect's record type takes it, so only a
 * law that names the positions refuses it (decision of 2026-12-03, "a class or error record is plain").
 *
 * @category models
 */
export class RecordFromNamed extends S.Class<RecordFromNamed, { readonly brand: unique symbol }>(
  $I.id("RecordFromNamed")
)(
  { n: S.Int.pipe(S.annotateKey({ description: "A number" })) },
  $I.named("RecordFromNamed", { description: "A class whose record came from named" })
) {}

/**
 * A class record that carries an `identifier` of its own: Effect's record allows it and it wins in the AST
 * (`Schema.ts:17477-17490`), while `.identifier` keeps the argument.
 *
 * @category models
 */
export class RecordOverride extends S.Class<RecordOverride, { readonly brand: unique symbol }>($I.id("RecordOverride"))(
  { n: S.Int.pipe(S.annotateKey({ description: "A number" })) },
  { description: "A class whose record overrides its identifier", identifier: "Elsewhere" }
) {}
