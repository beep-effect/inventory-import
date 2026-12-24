/**
 * The part of a row as the stores keep it, read as an Option. The one thing not to break: the stored column keeps its
 * number, 0 for a row that is one item, and every reader turns it into an Option through this one schema.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../internal/identity.ts"
import { oneItemPart } from "./PlannedRow.value.ts"

const isSplit = S.makeFilter((value: number) => value !== oneItemPart, {
  title: "Split row part",
  description: "A part number other than the one a row of one item is stored with"
})

/**
 * The part of a row that holds several items: any number but the one a row of one item is stored with.
 *
 * @see {@link SplitPart.Encoded} for the split part supplied as a number
 * @category models
 */
export const SplitPart = S.Int.check(isSplit).pipe(
  $I.annotate("SplitPart", {
    description: "The part of a row that holds several items: any number but the one a row of one item is stored with."
  }),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)
export type SplitPart = typeof SplitPart.Type
export declare namespace SplitPart {
  /**
   * The `SplitPart` shape as it is encoded.
   *
   * @see {@link SplitPart} for the schema that checks the split part supplied as a number
   * @category models
   */
  export type Encoded = number
}

/**
 * A stored part as an Option: none for a row that is one item, else the part. The test is `SplitPart`'s.
 *
 * **Example** (Omitting the part number for an unsplit row)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { splitPartOf } from "@inventory/catalog-domain/values/SplitPart.value"
 *
 * splitPartOf(0)
 * // => O.none()
 * ```
 *
 * **Example** (Keeping the part number for a split row)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { splitPartOf } from "@inventory/catalog-domain/values/SplitPart.value"
 *
 * splitPartOf(2)
 * // => O.some(2)
 * ```
 *
 * @category converting
 */
export const splitPartOf: (part: number) => O.Option<number> = O.liftPredicate(SplitPart.is)

/**
 * Reads a stored part through `part`, as an Option, and writes it back as the same number: 0 is none, any other
 * number `part` reads is the part. One member a case, as `ActStandingFromUndoneAt` reads an act's `undoneAt`.
 *
 * **Example** (Read a stored zero as an unsplit row)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as S from "effect/Schema"
 * import * as O from "effect/Option"
 * import { optionalPart } from "@inventory/catalog-domain/values/SplitPart.value"
 *
 * const read = S.decodeEffect(optionalPart(S.Int))
 * Effect.runSync(read(0)) // => O.none()
 * Effect.runSync(read(2)) // => O.some(2)
 * ```
 *
 * @category combinators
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
