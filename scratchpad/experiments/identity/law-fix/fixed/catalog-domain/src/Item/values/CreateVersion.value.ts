/**
 * The version a confirm's create gives an item: the confirm, the row and the part. The one thing not to break: the
 * create writes it and the take-back names it to remove the item, so both make it through this one schema, as
 * `${confirm}/${row}/${part}`.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as Tuple from "effect/Tuple"

import { $I } from "../../internal/identity.ts"

/**
 * The row of a confirm a create wrote: the confirm's id, the file's row and its part (0 for a row of one item).
 *
 * @category models
 * @since 0.0.0
 */
export class CreatedRow extends S.Opaque<CreatedRow, { readonly brand: unique symbol }>()(
  S.Struct({
    confirm: S.String.check(S.isMinLength(1)).pipe(S.annotateKey({ description: "The confirm that created the item" })),
    row: S.Int.check(S.isGreaterThanOrEqualTo(0)).pipe(S.annotateKey({ description: "The file's row" })),
    part: S.Int.check(S.isGreaterThanOrEqualTo(0)).pipe(
      S.annotateKey({ description: "The row's part; 0 for a row of one item" })
    )
  }).pipe($I.annotate("CreatedRow", { description: "The confirm, row and part a create wrote an item from" }))
) {}
/**
 * The encoded side of `CreatedRow`: the same fields.
 *
 * @category models
 * @since 0.0.0
 */
export declare namespace CreatedRow {
  export interface Encoded {
    readonly confirm: string
    readonly row: number
    readonly part: number
  }
}

/** A whole number written in digits, as the version spells a row and a part. */
const Digits = S.String.check(S.isPattern(/^(?:0|[1-9][0-9]*)$/, { expected: "a whole number in digits" })).pipe(
  S.decodeTo(S.FiniteFromString),
  S.decodeTo(S.Int)
)

/**
 * The version a create gives an item, read as the row it was created from: `${confirm}/${row}/${part}`.
 *
 * @example S.encodeEffect(CreateVersion)(CreatedRow.make({ confirm: "c-1", row: 12, part: 0 })) // "c-1/12/0"
 *
 * @category models
 * @since 0.0.0
 */
export const CreateVersion = S.TemplateLiteralParser([S.String.check(S.isMinLength(1)), "/", Digits, "/", Digits]).pipe(
  S.decodeTo(CreatedRow, {
    decode: SchemaGetter.transform(([confirm, , row, , part]) => ({ confirm, row, part })),
    encode: SchemaGetter.transform(({ confirm, row, part }: CreatedRow.Encoded) =>
      Tuple.make(confirm, "/", row, "/", part)
    )
  }),
  $I.annotate("CreateVersion", { description: "The version a create gives an item: confirm/row/part" })
)
/**
 * The decoded value of `CreateVersion`: the row the version names.
 *
 * @category models
 * @since 0.0.0
 */
export type CreateVersion = typeof CreateVersion.Type
/**
 * `CreateVersion` stored: the version's text.
 *
 * @category models
 * @since 0.0.0
 */
export declare namespace CreateVersion {
  export type Encoded = `${string}/${string}/${string}`
}
