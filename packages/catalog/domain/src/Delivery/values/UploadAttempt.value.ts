/**
 * The binding of an upload key to one upload. It outlives the upload's pieces, so a begin that arrives after the
 * upload ended still finds it.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { UploadStartDigest } from "@inventory/catalog-contract/Staging/values/UploadStartDigest.value"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { UploadKey } from "@inventory/catalog-contract/values/UploadKey.id"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"

import { $I } from "../../internal/identity.ts"

/**
 * One member's upload key, the upload it is bound to and the start it was first sent with
 *
 * **Details**
 *
 * The organization, the member and the key name the attempt together: the same key from another member is another
 * attempt. A begin under the key with another digest is refused.
 *
 * @see {@link UploadAttempt.Encoded} for fields such as `organizationId` and `key`
 * @category models
 */
export class UploadAttempt extends S.Opaque<UploadAttempt, { readonly brand: unique symbol }>()(
  S.Struct({
    organizationId: OrganizationId.annotateKey({ description: "The organization the file was sent to" }),
    memberId: MemberId.annotateKey({ description: "The member who sent it" }),
    key: UploadKey.annotateKey({ description: "The key the browser chose for this file" }),
    uploadId: ImportId.annotateKey({ description: "The upload the key is bound to, and the import it becomes" }),
    digest: UploadStartDigest.annotateKey({ description: "The digest of the start the key was first sent with" })
  }).pipe(
    $I.annotate("UploadAttempt", {
      description: "One member's upload key, the upload it is bound to and the start it was first sent with"
    })
  )
) {}
export declare namespace UploadAttempt {
  /**
   * The `UploadAttempt` shape as it is encoded.
   *
   * @see {@link UploadAttempt} for the schema that checks fields such as `organizationId` and `key`
   * @category models
   */
  export interface Encoded {
    readonly organizationId: string
    readonly memberId: string
    readonly key: string
    readonly uploadId: string
    readonly digest: string
  }
}
