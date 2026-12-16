/**
 * The harness and session that submitted a claim.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"

/**
 * The harness and session that submitted a claim.
 *
 * @see {@link SessionLabel.Encoded} for the harness name and session identifier.
 * @category models
 */
export class SessionLabel extends S.Opaque<SessionLabel, { readonly brand: unique symbol }>()(
  S.Struct({
    harness: S.NonEmptyString.annotateKey({ description: "Reporting harness." }),
    session: S.NonEmptyString.annotateKey({ description: "Session identifier." })
  }).pipe($I.annotate("SessionLabel", { description: "The harness and session that submitted a claim." }))
) {}
export declare namespace SessionLabel {
  /**
   * The encoded form of SessionLabel.
   *
   * @see {@link SessionLabel} for requiring both labels to be nonempty.
   * @category models
   */
  export interface Encoded {
    readonly harness: string
    readonly session: string
  }
}
