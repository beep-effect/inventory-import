/**
 * The version a confirm's create gives an item: the confirm, the row and the part. The one thing not to break: the
 * create writes it, the take-back names it to remove the item and its preview counts by it what can be removed, so all
 * three make it through this one schema, as `${confirm}/${row}/${part}`.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as Tuple from "effect/Tuple"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../internal/identity.ts"

/**
 * The confirm, row and part a create wrote an item from
 *
 * @see {@link CreatedRow.Encoded} for fields such as `confirm` and `row`
 * @see {@link CreateVersion} for the codec that writes the row as `confirm/row/part`
 * @category models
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
export declare namespace CreatedRow {
  /**
   * The `CreatedRow` shape as it is encoded.
   *
   * @see {@link CreatedRow} for the schema that checks fields such as `confirm` and `row`
   * @category models
   */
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
 * The version a create gives an item: confirm/row/part
 *
 * **Details**
 *
 * The version `${confirm}/${row}/${part}` decodes to the {@link CreatedRow} that created the item.
 *
 * **Example** (Encode the confirm, row and part as a version)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as S from "effect/Schema"
 * import { CreateVersion, CreatedRow } from "@inventory/catalog-domain/Item/values/CreateVersion.value"
 *
 * const row = CreatedRow.make({ confirm: "c-1", row: 12, part: 0 })
 * Effect.runSync(S.encodeEffect(CreateVersion)(row)) // => "c-1/12/0"
 * ```
 *
 * @see {@link CreateVersion.Encoded} for the slash-separated confirm, row and part
 * @category models
 */
export const CreateVersion = S.TemplateLiteralParser([S.String.check(S.isMinLength(1)), "/", Digits, "/", Digits]).pipe(
  S.decodeTo(CreatedRow, {
    decode: SchemaGetter.transform(([confirm, , row, , part]) => ({ confirm, row, part })),
    encode: SchemaGetter.transform(({ confirm, row, part }: CreatedRow.Encoded) =>
      Tuple.make(confirm, "/", row, "/", part)
    )
  }),
  $I.annotate("CreateVersion", { description: "The version a create gives an item: confirm/row/part" }),
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema),
    encodeUnknownOption: S.encodeUnknownOption(schema),
    encodeUnknownEffect: S.encodeUnknownEffect(schema)
  }))
)
export type CreateVersion = typeof CreateVersion.Type
export declare namespace CreateVersion {
  /**
   * The `CreateVersion` shape as it is encoded.
   *
   * @see {@link CreateVersion} for the schema that checks the slash-separated confirm, row and part
   * @category models
   */
  export type Encoded = `${string}/${string}/${string}`
}
