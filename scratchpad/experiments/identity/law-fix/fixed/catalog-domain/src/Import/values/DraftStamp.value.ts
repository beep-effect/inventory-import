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
 * Who confirmed an import, as the member record held it at the press, and when. A reopened import keeps the stamp of
 * the confirm it was reopened from.
 *
 * @category models
 * @since 0.0.0
 */
export class DraftStamp extends S.Opaque<DraftStamp, { readonly brand: unique symbol }>()(
  S.Struct({
    by: S.String.pipe(S.annotateKey({ description: "Who confirmed, as the member record held it at the press" })),
    at: Instant.pipe(S.annotateKey({ description: "When the confirm was recorded" }))
  }).pipe($I.annotate("DraftStamp", { description: "Who confirmed an import and when" }))
) {}
/**
 * The encoded side of `DraftStamp`: the same fields, the moment as its text.
 *
 * @category models
 * @since 0.0.0
 */
export declare namespace DraftStamp {
  export interface Encoded {
    readonly by: string
    readonly at: Instant.Encoded
  }
}

/**
 * The stamp as the host's import row reads it: the `importedBy` and `importedAt` columns selected as one JSON object,
 * or null for an import never confirmed.
 *
 * @category models
 * @since 0.0.0
 */
export const DraftStampJson = S.fromJsonString(DraftStamp).pipe($I.annotate("DraftStampJson", {
  description: "Who confirmed an import and when, as the one JSON text the import row is read with"
}))
/**
 * The decoded value of `DraftStampJson`.
 *
 * @category models
 * @since 0.0.0
 */
export type DraftStampJson = typeof DraftStampJson.Type
/**
 * `DraftStampJson` stored: its JSON text.
 *
 * @category models
 * @since 0.0.0
 */
export declare namespace DraftStampJson {
  export type Encoded = string
}
