/**
 * An upload that has not finished, as stored, without its pieces.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"

import { $I } from "../../internal/identity.ts"

/** An upload that has not finished: who started it, what file, and how many rows in how many pieces will follow. */
export class Upload extends S.Opaque<Upload, { readonly brand: unique symbol }>()(
  S.Struct({
    id: ImportId,
    fileName: S.String,
    headJson: S.String,
    rowCount: S.Int,
    chunkCount: S.Int
  }).pipe($I.annotate("Upload", { description: "An unfinished upload, without its pieces" }))
) {}
/** `Upload` on the wire: an upload that has not finished. */
export declare namespace Upload {
  export interface Encoded {
    readonly id: string
    readonly fileName: string
    readonly headJson: string
    readonly rowCount: number
    readonly chunkCount: number
  }
}
