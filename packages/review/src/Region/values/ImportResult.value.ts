/**
 * `ImportResult`, as `ReviewRegion.schema.ts` first wrote it; its identity is the one it had there
 * (`$ReviewId.create("ReviewRegion")`).
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $ReviewId } from "../../internal/identity.ts"
import { HeldRow } from "./HeldRow.value.ts"
import { ReadyRow } from "./ReadyRow.value.ts"

const $I = $ReviewId.create("ReviewRegion")

/** What the import button hands the caller: the rows to import and the rows held back, every row in one of them. */
export class ImportResult extends S.Opaque<ImportResult, { readonly brand: unique symbol }>()(
  S.Struct({
    ready: S.Array(ReadyRow).pipe(S.annotateKey({ description: "The rows to import" })),
    held: S.Array(HeldRow).pipe(S.annotateKey({ description: "The rows not imported, each with its reason" }))
  }).pipe($I.annoteSchema("ImportResult", { description: "The rows to import and the rows held back" }))
) {}
/** `ImportResult` as it is encoded. */
export declare namespace ImportResult {
  export interface Encoded {
    readonly ready: ReadonlyArray<ReadyRow.Encoded>
    readonly held: ReadonlyArray<HeldRow.Encoded>
  }
}
