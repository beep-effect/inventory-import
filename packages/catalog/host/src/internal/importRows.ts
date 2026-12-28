/**
 * What the import store's statements bind and read, as schemas a test can generate from: the store's statements are
 * built inside its layer, so the shapes they encode live here. The one thing not to break: every moment is a
 * `D1Instant`, so `createdAt < before` in SQL is a comparison in time, and every id is the brand the row holds.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { D1Instant } from "@beep/d1/D1Instant"

import { StagedHeadJson } from "@inventory/catalog-contract/Staging/values/StagedHeadJson.value"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { UploadKey } from "@inventory/catalog-contract/values/UploadKey.id"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import type { Member } from "@inventory/kernel/Member"

import { $I } from "./identity.ts"

/**
 * Who acts, as a statement binds them: their organization, their member id and their name
 *
 * **Details**
 *
 * Who is acting and where: every write is scoped to the actor's organization and names them in the audit line.
 *
 * @see {@link Acting.Encoded} for fields such as `org` and `actor`
 * @category models
 */
export class Acting extends S.Opaque<Acting, { readonly brand: unique symbol }>()(
  S.Struct({ org: OrganizationId, actor: MemberId, name: S.String }).pipe(
    $I.annotate("Acting", {
      description: "Who acts, as a statement binds them: their organization, their member id and their name"
    })
  )
) {
  /** The member who acts, under the names the statements bind. */
  static readonly ofMember = (member: Member): Acting =>
    Acting.make({ org: member.organizationId, actor: member.id, name: member.name })
}
export declare namespace Acting {
  /**
   * The organization, member ID, and member name that a write binds to its audit entry.
   *
   * @see {@link Acting} for the schema that checks fields such as `org` and `actor`
   * @category models
   */
  export interface Encoded {
    readonly org: string
    readonly actor: string
    readonly name: string
  }
}

/**
 * A new upload as importUpload stores it
 *
 * **Details**
 *
 * A new upload as `importUpload` stores it: the id it is given, the browser's key for the file (a begin sent again
 * with the same key is the same upload), its head, how many rows and pieces will follow, and when it began.
 * The organization and actor come from {@link Acting}.
 *
 * @see {@link UploadInsert.Encoded} for fields such as `org` and `actor`
 * @category models
 */
export class UploadInsert extends S.Opaque<UploadInsert, { readonly brand: unique symbol }>()(
  S.Struct({
    ...Acting.fields,
    id: ImportId,
    key: UploadKey,
    fileName: S.String,
    headJson: StagedHeadJson,
    rowCount: S.Int,
    chunkCount: S.Int,
    at: D1Instant
  }).pipe($I.annotate("UploadInsert", { description: "A new upload as importUpload stores it" }))
) {
  static readonly encodeEffect = S.encodeEffect(this)
}

export declare namespace UploadInsert {
  /**
   * The upload metadata and expected row and piece counts bound when an upload starts.
   *
   * @see {@link UploadInsert} for the schema that checks fields such as `org` and `actor`
   * @category models
   */
  export interface Encoded {
    readonly org: OrganizationId.Encoded
    readonly actor: MemberId.Encoded
    readonly name: string
    readonly id: string
    readonly key: UploadKey.Encoded
    readonly fileName: string
    readonly headJson: string
    readonly rowCount: number
    readonly chunkCount: number
    readonly at: D1Instant.Encoded
  }
}
