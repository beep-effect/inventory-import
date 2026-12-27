/**
 * Who confirmed an import and when: the two a confirm stamps in one statement. The one thing not to break: a stored
 * import has both or neither, so a result is read from the stamp whole.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { Instant } from "@inventory/kernel/Text"

import { $I } from "../../internal/identity.ts"

/**
 * Who confirmed an import and when
 *
 * **Details**
 *
 * Who confirmed an import, as the member record held it at the press, and when. A reopened import keeps the stamp of
 * the confirm it was reopened from.
 *
 * @see {@link DraftStamp.Encoded} for the `by` and `at` fields
 * @category models
 */
export class DraftStamp extends S.Opaque<DraftStamp, { readonly brand: unique symbol }>()(
  S.Struct({
    by: S.String.pipe(S.annotateKey({ description: "Who confirmed, as the member record held it at the press" })),
    at: Instant.pipe(S.annotateKey({ description: "When the confirm was recorded" }))
  }).pipe($I.annotate("DraftStamp", { description: "Who confirmed an import and when" }))
) {}
export declare namespace DraftStamp {
  /**
   * The `DraftStamp` shape as it is encoded.
   *
   * @see {@link DraftStamp} for the schema that checks the `by` and `at` fields
   * @category models
   */
  export interface Encoded {
    readonly by: string
    readonly at: Instant.Encoded
  }
}

/**
 * Who confirmed an import and when, as the one JSON text the import row is read with
 *
 * **Details**
 *
 * The stamp as the host's import row reads it: the name and time of the import's last confirm selected as one JSON
 * object, or null for an import never confirmed.
 *
 * @see {@link DraftStampJson.Encoded} for the draft stamp json supplied as a string
 * @see {@link DraftStamp} for the fields decoded from the JSON object
 * @category models
 */
export const DraftStampJson = S.fromJsonString(DraftStamp).pipe(
  $I.annotate("DraftStampJson", {
    description: "Who confirmed an import and when, as the one JSON text the import row is read with"
  })
)
export type DraftStampJson = typeof DraftStampJson.Type
export declare namespace DraftStampJson {
  /**
   * The `DraftStampJson` shape as it is encoded.
   *
   * @see {@link DraftStampJson} for the schema that checks the draft stamp json supplied as a string
   * @category models
   */
  export type Encoded = string
}
