/**
 * `ImportStaged` as `ImportBatchStore` keeps it: the import's organization and its file's name, which its lines name.
 * The one thing not to break: it carries the place of its event, so a write handed twice is written once (decision 18).
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"
import { ImportKey } from "../../values/ImportKey.id.ts"
import { InputPlace } from "./InputPlace.value.ts"

const organizationId = S.String.check(S.isMinLength(1)).pipe(
  S.annotateKey({ description: "The organization of the import, from its staging" })
)

/**
 * An import staged: its organization and file name, kept for its lines
 *
 * **Details**
 *
 * `ImportStaged` as the store keeps it: the import's organization and its file's name, which a confirm's line names.
 *
 * @see {@link BatchStaged.Encoded} for fields such as `place` and `importId`
 * @category models
 */
export class BatchStaged extends S.Opaque<BatchStaged, { readonly brand: unique symbol }>()(
  S.Struct({
    place: InputPlace,
    importId: ImportKey.pipe(S.annotateKey({ description: "The import staged" })),
    organizationId,
    fileName: S.String.pipe(S.annotateKey({ description: "The staged file's name, for the lines" }))
  }).pipe(
    $I.annotate("BatchStaged", { description: "An import staged: its organization and file name, kept for its lines" })
  )
) {}
export declare namespace BatchStaged {
  /**
   * The `BatchStaged` shape as it is encoded.
   *
   * @see {@link BatchStaged} for the schema that checks fields such as `place` and `importId`
   * @category models
   */
  export interface Encoded {
    readonly place: InputPlace.Encoded
    readonly importId: string
    readonly organizationId: string
    readonly fileName: string
  }
}
