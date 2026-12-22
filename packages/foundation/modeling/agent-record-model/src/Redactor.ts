/**
 * The port that strips secrets from captured bytes on the machine, before they are kept: each hit is replaced by a
 * placeholder that names its kind, and counted. A session with secrets in it is still kept, with the secrets gone.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import type * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { RedactionCount } from "./Evidence.schema.ts"
import { $I } from "./internal/identity.ts"

/**
 * Bytes with their secrets replaced, and the counts
 *
 * **Details**
 *
 * Bytes with every secret found replaced, and how many of each kind were replaced.
 *
 * @see {@link Redacted.Encoded} for the `bytes` and `redactions` fields
 * @category models
 */
export class Redacted extends S.Opaque<Redacted, { readonly brand: unique symbol }>()(
  S.Struct({
    bytes: S.Uint8Array.pipe(S.annotateKey({ description: "The bytes with each secret replaced" })),
    redactions: S.Array(RedactionCount).pipe(
      S.annotateKey({ description: "How many secrets of each kind were replaced; a kind not listed had none" })
    )
  }).pipe($I.annotate("Redacted", { description: "Bytes with their secrets replaced, and the counts" }))
) {}

export declare namespace Redacted {
  /**
   * `Redacted` on the wire.
   *
   * @see {@link Redacted} for the schema that checks the `bytes` and `redactions` fields
   * @category models
   */
  export interface Encoded {
    readonly bytes: Uint8Array
    readonly redactions: ReadonlyArray<RedactionCount.Encoded>
  }
}

/**
 * What the redactor does.
 *
 * @category services
 */
export interface RedactorShape {
  /** The bytes with every secret it finds replaced by a typed placeholder, and the counts by kind. */
  readonly redact: (bytes: Uint8Array) => Effect.Effect<Redacted>
}

/**
 * The redactor that runs on the machine before anything is kept.
 *
 * @category services
 */
export class Redactor extends Context.Service<Redactor, RedactorShape>()($I.id("Redactor")) {}
