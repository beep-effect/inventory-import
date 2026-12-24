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
 * The draft's starting details and upload Activity
 *
 * **Details**
 *
 * What staging writes with the draft's initial place and its Activity line.
 *
 * **Gotchas**
 *
 * `activity` carries no key annotation: annotating an `S.Opaque` field rebuilds it as its plain struct.
 *
 * @see {@link DraftStart.Encoded} for fields such as `organizationId` and `fileName`
 * @category models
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
export declare namespace DraftStart {
  /**
   * The `DraftStart` shape as it is encoded.
   *
   * @see {@link DraftStart} for the schema that checks fields such as `organizationId` and `fileName`
   * @category models
   */
  export interface Encoded {
    readonly organizationId: string
    readonly fileName: StagedFileName.Encoded
    readonly needsAtStart: number
    readonly activity: DraftUploadActivity.Encoded
  }
}
