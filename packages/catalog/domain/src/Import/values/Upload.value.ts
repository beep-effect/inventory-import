/**
 * An upload that has not finished, as stored, without its pieces.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"

import { $I } from "../../internal/identity.ts"

/**
 * An unfinished upload, without its pieces
 *
 * **Details**
 *
 * An upload that has not finished: who started it, what file, and how many rows in how many pieces will follow.
 *
 * @category models
 */
export class Upload extends S.Opaque<Upload, { readonly brand: unique symbol }>()(
  S.Struct({
    id: ImportId,
    fileName: S.String,
    headJson: S.String,
    rowCount: S.Int,
    chunkCount: S.Int
  }).pipe($I.annotate("UnfinishedUpload", { description: "An unfinished upload, without its pieces" }))
) {}
export declare namespace Upload {
  /**
   * The `Upload` shape as it is encoded.
   *
   * @category models
   */
  export interface Encoded {
    readonly id: string
    readonly fileName: string
    readonly headJson: string
    readonly rowCount: number
    readonly chunkCount: number
  }
}
