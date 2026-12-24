/**
 * One chunk of staged rows as it crosses from the reader worker to the page, in the wire's form: a cell's `shown` is
 * an `Option`, which the copy between threads would not keep.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import { StagedRow } from "@inventory/catalog-contract/Staging/values/StagedRow.value"

import { $I } from "../../internal/identity.ts"

/**
 * One chunk of staged rows on the reader wire
 *
 * **Details**
 *
 * Each entry in the chunk is a {@link StagedRow}.
 *
 * @see {@link StagedRows.Encoded} for the list of staged rows in one chunk
 * @category models
 */
export const StagedRows = S.Array(StagedRow).pipe(
  $I.annotate("StagedRows", { description: "One chunk of staged rows on the reader wire" }),
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema),
    encodeEffect: S.encodeEffect(schema),
    encodeUnknownEffect: S.encodeUnknownEffect(schema)
  }))
)
export type StagedRows = typeof StagedRows.Type
export declare namespace StagedRows {
  /**
   * The encoded form accepted by the `StagedRows` schema.
   *
   * @see {@link StagedRows} for the schema that checks the list of staged rows in one chunk
   * @category models
   */
  export type Encoded = ReadonlyArray<StagedRow.Encoded>
}
