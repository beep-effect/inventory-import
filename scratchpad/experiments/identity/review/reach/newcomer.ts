/**
 * Daily use: the three declarations a person writes most often (research 01, section 5: an exported schema const,
 * 695; an `S.Opaque` class over a struct, 569; a tagged error, 116 in owned src), each written five times as a
 * newcomer would, from the docs of `Identity.ts` alone. The first of each five is right; the others are the slips a
 * newcomer makes. Each slip says who stops it: the type (`@ts-expect-error` below), the identity law as
 * `Identity.ts` sketches it (name equals its declaration, once per package, package name equals `package.json`,
 * a class or error record has a description), the Effect language service, or nobody.
 *
 * @packageDocumentation
 */
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"

// ---------------------------------------------------------------------------------------------------------------
// 1. An exported schema const.
// ---------------------------------------------------------------------------------------------------------------

/**
 * A1, right.
 *
 * @category schemas
 */
export const Aisle = S.String.pipe($I.annotate("Aisle", { description: "An aisle of the store" }))

/**
 * A2, the name differs from the const by a letter. Type: lets it through. Law: refuses (name equals const).
 *
 * @category schemas
 */
export const Bay = S.String.pipe($I.annotate("Bays", { description: "A bay of an aisle" }))

/**
 * A3, Effect's own `.annotate` with the composer's id written into the record by hand. Type: lets it through
 * (`identifier` is an Effect key). Law: refuses only if it refuses the `identifier` KEY in src, not only a literal
 * value; the sketch says "a hand-written identifier", which this is not by its value.
 *
 * @category schemas
 */
export const Level = S.Int.annotate({ identifier: $I.id("Level"), description: "A level of a bay" })

/**
 * A4, a check added after the name. Type: lets it through. Law as sketched: lets it through (the literal equals
 * the const). Run time: the identifier is gone (`reach.test.ts`, "loses the identifier").
 *
 * @category schemas
 */
export const Shelfmark = S.String.pipe(
  $I.annotate("Shelfmark", { description: "The mark painted on a shelf" }),
  S.check(S.isMinLength(1))
)

/**
 * A5, an empty description. Type: lets it through (`description: string`). Law as sketched: lets it through (it
 * asks a class or error record for one, and the type already "has" one here).
 *
 * @category schemas
 */
export const Side = LiteralKit(["left", "right"]).pipe($I.annotate("Side", { description: "" }))

// Refused by the type, as they should be:
// @ts-expect-error no description
export const NoWords = S.String.pipe($I.annotate("NoWords", {}))
// @ts-expect-error white space in the name
export const TwoWords = S.String.pipe($I.annotate("Two Words", { description: "d" }))

// ---------------------------------------------------------------------------------------------------------------
// 2. An S.Opaque class over a struct.
// ---------------------------------------------------------------------------------------------------------------

/**
 * B1, right.
 *
 * @category models
 */
export class Bin extends S.Opaque<Bin, { readonly brand: unique symbol }>()(
  S.Struct({ code: S.String.pipe(S.annotateKey({ description: "The code on the bin" })) }).pipe(
    $I.annotate("Bin", { description: "A bin on a shelf" })
  )
) {}

/**
 * B2, the name pluralised. Type: lets it through. Law: refuses.
 *
 * @category models
 */
export class Crate extends S.Opaque<Crate, { readonly brand: unique symbol }>()(
  S.Struct({ code: S.String.pipe(S.annotateKey({ description: "The code on the crate" })) }).pipe(
    $I.annotate("Crates", { description: "A crate on the floor" })
  )
) {}

/**
 * B3, the name put on a field instead of on the struct. Type: lets it through. Law: lets it through unless it reads
 * WHERE the call stands (the outer chain of the class's argument), not only that the class holds a call whose
 * literal equals its name. Run time: the class has no identifier; the field schema has the class's.
 *
 * @category models
 */
export class Pallet extends S.Opaque<Pallet, { readonly brand: unique symbol }>()(
  S.Struct({ code: S.String.pipe($I.annotate("Pallet", { description: "A pallet in the yard" })) })
) {}

/**
 * B4, `named` handed to Effect's `.annotate`. Type: lets it through. Run time: the same identifier. Law: refuses
 * only if it names the position each verb belongs in; otherwise the repository gets a second spelling.
 *
 * @category models
 */
export class Tote extends S.Opaque<Tote, { readonly brand: unique symbol }>()(
  S.Struct({ code: S.String.pipe(S.annotateKey({ description: "The code on the tote" })) }).annotate(
    $I.named("Tote", { description: "A tote on a cart" })
  )
) {}

/**
 * B5, the Effect form a newcomer copies from Effect's docs: no composer at all. Type: lets it through. Law: refuses.
 *
 * @category models
 */
export class Cart extends S.Opaque<Cart, { readonly brand: unique symbol }>()(
  S.Struct({ wheels: S.Int.pipe(S.annotateKey({ description: "How many wheels" })) }).annotate({
    description: "A cart"
  })
) {}

// ---------------------------------------------------------------------------------------------------------------
// 3. A tagged error.
// ---------------------------------------------------------------------------------------------------------------

/**
 * C1, right: class, Self, id and tag, four times the same word; a plain record.
 *
 * @category errors
 */
export class BinMissing extends S.TaggedError<BinMissing, { readonly brand: unique symbol }>($I.id("BinMissing"))(
  "BinMissing",
  { code: S.String.pipe(S.annotateKey({ description: "The code that matched no bin" })) },
  { description: "No bin has that code" }
) {}

/**
 * C2, the id left out, as Effect's docs write it. Type: lets it through (the identifier is optional). Law: refuses.
 *
 * @category errors
 */
export class CrateMissing extends S.TaggedError<CrateMissing, { readonly brand: unique symbol }>()(
  "CrateMissing",
  {},
  { description: "No crate has that code" }
) {}

/**
 * C3, the record from `named`, as the scenario's checks and blocks write it. Type: lets it through. Law: lets it
 * through unless it names positions (the record has a description, which is all the sketch asks).
 *
 * @category errors
 */
export class PalletMissing extends S.TaggedError<PalletMissing, { readonly brand: unique symbol }>(
  $I.id("PalletMissing")
)("PalletMissing", {}, $I.named("PalletMissing", { description: "No pallet has that code" })) {}

/** C4's tag, shared with its id, as `AccessForms.runtime.ts:67` shares `formPressFailedTag` today. */
const toteMissingTag = "ToteMissing"

/**
 * C4, a right declaration the law refuses: the name comes from a const whose type is the literal, so the type takes
 * it, and the law (which reads a literal at the call) cannot.
 *
 * @category errors
 */
export class ToteMissing extends S.TaggedError<ToteMissing, { readonly brand: unique symbol }>($I.id(toteMissingTag))(
  toteMissingTag,
  {},
  { description: "No tote has that code" }
) {}

/**
 * C5, the record with no description. Type: lets it through (Effect's record). Law: refuses.
 *
 * @category errors
 */
export class CartMissing extends S.TaggedError<CartMissing, { readonly brand: unique symbol }>($I.id("CartMissing"))(
  "CartMissing",
  {}
) {}

// A name with a no-break space or a carriage return: the type's white-space rule reads a space, a newline and a tab.
/** Let through by the type: a no-break space. */
export const nbsp = $I.id("Shelf Count")
/** Let through by the type: a carriage return. */
export const carriageReturn = $I.id("Shelf\rCount")
