/**
 * The part of a row as the stores keep it, read as an Option. The one thing not to break: the stored column keeps its
 * number, 0 for a row that is one item, and every reader turns it into an Option through this one schema.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"

import { $I } from "../internal/identity.ts"
import { oneItemPart } from "./PlannedRow.value.ts"

const isSplit = S.makeFilter((value: number) => value !== oneItemPart, $I.named("SplitPart", {
  title: "Split row part",
  description: "A part number other than the one a row of one item is stored with"
}))

/**
 * The part of a row that holds several items: any number but the one a row of one item is stored with.
 *
 * @category models
 * @since 0.0.0
 */
export const SplitPart = S.Int.check(isSplit)
/**
 * The decoded value of `SplitPart`.
 *
 * @category models
 * @since 0.0.0
 */
export type SplitPart = typeof SplitPart.Type
/**
 * The encoded side of `SplitPart`: the same number.
 *
 * @category models
 * @since 0.0.0
 */
export declare namespace SplitPart {
  export type Encoded = number
}

/**
 * A stored part as an Option: none for a row that is one item, else the part. The test is `SplitPart`'s.
 *
 * @example splitPartOf(0) // O.none()
 * @example splitPartOf(2) // O.some(2)
 *
 * @category behavior
 * @since 0.0.0
 */
export const splitPartOf: (part: number) => O.Option<number> = O.liftPredicate(S.is(SplitPart))

/**
 * Reads a stored part through `part`, as an Option, and writes it back as the same number: 0 is none, any other
 * number `part` reads is the part. One member a case, as `ActStandingFromUndoneAt` reads an act's `undoneAt`.
 *
 * @example S.decodeUnknownSync(optionalPart(S.Int))(0) // O.none()
 *
 * @category models
 * @since 0.0.0
 */
export const optionalPart = (part: S.Codec<number, number>) =>
  S.Union([
    S.Literal(oneItemPart).pipe(
      S.decodeTo(S.Option(S.Int).check(S.makeFilter(O.isNone, { title: "A row of one item" })), {
        decode: SchemaGetter.transform(() => O.none()),
        encode: SchemaGetter.transform((): typeof oneItemPart => oneItemPart)
      })
    ),
    part.pipe(
      S.check(isSplit),
      S.decodeTo(
        S.Option(part.pipe(S.toType, S.check(isSplit))).check(
          S.makeFilter(O.isSome, { title: "A part of a split row" })
        ),
        {
          decode: SchemaGetter.transform(O.some),
          encode: SchemaGetter.transformOptional(O.flatten)
        }
      )
    )
  ])
