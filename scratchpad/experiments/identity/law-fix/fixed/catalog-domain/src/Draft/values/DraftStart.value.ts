/**
 * What staging writes with the draft's first place: its organization, the file's name, the rows that needed a decision
 * at staging and the upload's Activity line. The one thing not to break: only the staging's write carries it.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { StagedFileName } from "../../Import/values/StagedFileName.value.ts"
import { $I } from "../../internal/identity.ts"
import { DraftUploadActivity } from "./DraftUploadActivity.value.ts"

/**
 * What staging writes with the draft's initial place and its Activity line.
 *
 * **Gotchas**
 *
 * `activity` carries no key annotation: annotating an `S.Opaque` field rebuilds it as its plain struct.
 *
 * @category models
 * @since 0.0.0
 */
export class DraftStart extends S.Opaque<DraftStart, { readonly brand: unique symbol }>()(
  S.Struct({
    organizationId: S.String.pipe(S.annotateKey({ description: "The organization the import was staged in" })),
    fileName: StagedFileName.pipe(S.annotateKey({ description: "The file name recorded at staging" })),
    needsAtStart: S.Natural.pipe(
      S.annotateKey({ description: "Rows that needed a decision when the file was staged" })
    ),
    activity: DraftUploadActivity
  }).pipe($I.annotate("DraftStart", { description: "The draft's starting details and upload Activity" }))
) {}
/**
 * The encoded side of `DraftStart`: the same fields.
 *
 * @category models
 * @since 0.0.0
 */
export declare namespace DraftStart {
  export interface Encoded {
    readonly organizationId: string
    readonly fileName: StagedFileName.Encoded
    readonly needsAtStart: number
    readonly activity: DraftUploadActivity.Encoded
  }
}
