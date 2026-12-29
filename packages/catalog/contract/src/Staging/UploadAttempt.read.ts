/**
 * What a begin answers: the upload its key is bound to, and how that upload stands. A begin that arrives late is
 * answered for the first upload and starts no other.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../internal/identity.ts"
import { ImportId } from "../values/ImportId.id.ts"

/**
 * Bound: its upload never began. Uploading: its pieces are on their way. Finished: it became an import. Discarded: it
 * was cancelled. Expired: it was left too long
 *
 * @see {@link UploadStanding.Encoded} for the input alternatives including `"Bound"` and `"Uploading"`
 * @category models
 */
export const UploadStanding = LiteralKit(["Bound", "Uploading", "Finished", "Discarded", "Expired"]).pipe(
  $I.annotate("UploadStanding", {
    description:
      "Bound: its upload never began. Uploading: its pieces are on their way. Finished: it became an import. Discarded: it was cancelled. Expired: it was left too long"
  })
)
export type UploadStanding = typeof UploadStanding.Type
export declare namespace UploadStanding {
  /**
   * `UploadStanding` on the wire.
   *
   * @see {@link UploadStanding} for the schema that distinguishes cases such as `"Bound"` and `"Uploading"`
   * @category models
   */
  export type Encoded = "Bound" | "Uploading" | "Finished" | "Discarded" | "Expired"
}

/**
 * The upload a key is bound to, and how it stands
 *
 * **Details**
 *
 * Only `Discarded` and `Expired` are proof that this upload can no longer become an import. After any other answer,
 * or none, the sender keeps its key.
 *
 * @see {@link AttemptAnswer.Encoded} for the `id` and `stands` fields
 * @category models
 */
export class AttemptAnswer extends S.Opaque<AttemptAnswer, { readonly brand: unique symbol }>()(
  S.Struct({
    id: ImportId.annotateKey({ description: "The upload's id, and the import's once the upload has finished" }),
    stands: UploadStanding.annotateKey({ description: "How that upload stands" })
  }).pipe($I.annotate("AttemptAnswer", { description: "The upload a key is bound to, and how it stands" }))
) {}
export declare namespace AttemptAnswer {
  /**
   * `AttemptAnswer` on the wire.
   *
   * @see {@link AttemptAnswer} for the schema that checks the `id` and `stands` fields
   * @category models
   */
  export interface Encoded {
    readonly id: string
    readonly stands: UploadStanding.Encoded
  }
}
