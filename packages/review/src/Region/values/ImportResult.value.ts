/**
 * `ImportResult`, as `ReviewRegion.schema.ts` first wrote it.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"
import { HeldRow } from "./HeldRow.value.ts"
import { ReadyRow } from "./ReadyRow.value.ts"

/**
 * The rows to import and the rows held back
 *
 * **Details**
 *
 * What the import button hands the caller: the rows to import and the rows held back, every row in one of them.
 *
 * @see {@link ImportResult.Encoded} for the `ready` and `held` fields
 * @category models
 */
export class ImportResult extends S.Opaque<ImportResult, { readonly brand: unique symbol }>()(
  S.Struct({
    ready: S.Array(ReadyRow).pipe(S.annotateKey({ description: "The rows to import" })),
    held: S.Array(HeldRow).pipe(S.annotateKey({ description: "The rows not imported, each with its reason" }))
  }).pipe($I.annotate("ImportResult", { description: "The rows to import and the rows held back" }))
) {}
export declare namespace ImportResult {
  /**
   * `ImportResult` as it is encoded.
   *
   * @see {@link ImportResult} for the schema that checks the `ready` and `held` fields
   * @category models
   */
  export interface Encoded {
    readonly ready: ReadonlyArray<ReadyRow.Encoded>
    readonly held: ReadonlyArray<HeldRow.Encoded>
  }
}
