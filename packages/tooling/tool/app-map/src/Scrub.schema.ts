/**
 * Captures enter in memory. The failure identifies only an output slot, byte offset and digest.
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "./internal/identity.ts"

/** Input supplied by the capture owner, including the complete in-memory session value list.
 * @category models
 */
export class CaptureInput extends S.Opaque<CaptureInput, { readonly brand: unique symbol }>()(
  S.Struct({
    har: S.Struct({
      log: S.Struct({
        entries: S.Array(S.JsonObject).pipe(S.annotateKey({ description: "Entries in capture order" }))
      }).pipe(S.annotateKey({ description: "HTTP archive log" }))
    }).pipe(S.annotateKey({ description: "HTTP archive" })),
    streams: S.Array(S.String).pipe(S.annotateKey({ description: "Captured stream texts" })),
    secrets: S.Array(S.RedactedFromValue(S.NonEmptyString, { disallowEncode: true })).pipe(
      S.annotateKey({ description: "Secret inventory supplied by the session owner" })
    )
  }).pipe($I.annotate("CaptureInput", { description: "HAR entries, stream texts and session-held secret values" }))
) {}

/** A proposed output still contains a session value.
 * @category errors
 */
export class ScrubHit extends S.TaggedError<ScrubHit, { readonly brand: unique symbol }>($I.id("ScrubHit"))(
  "ScrubHit",
  {
    file: S.String.pipe(S.annotateKey({ description: "Safe output slot identifier" })),
    offset: S.Int.pipe(S.annotateKey({ description: "Zero-based byte offset in the output slot" })),
    sha256: S.String.pipe(S.annotateKey({ description: "SHA-256 digest" }))
  },
  { description: "A session value survived scrubbing" }
) {
  constructor(input: Omit<ScrubHit.Encoded, "_tag">, options?: S.MakeOptions) {
    super(input, options)
    Object.defineProperty(this, "message", {
      value: `Withheld ${this.file} at byte ${this.offset} (SHA-256 ${this.sha256})`,
      configurable: true,
      writable: true
    })
  }
}

/** The capture envelope supplied by the session owner. */
export declare namespace CaptureInput {
  /**
   * Fields carried by the encoded representation.
   *
   * @category models
   */
  export interface Encoded {
    readonly har: { readonly log: { readonly entries: ReadonlyArray<S.JsonObject> } }
    readonly streams: ReadonlyArray<string>
    readonly secrets: ReadonlyArray<string>
  }
}
/** Safe fields for reporting a withheld output. */
export declare namespace ScrubHit {
  /**
   * Fields carried by the encoded representation.
   *
   * @category models
   */
  export interface Encoded {
    readonly _tag: "ScrubHit"
    readonly file: string
    readonly offset: number
    readonly sha256: string
  }
}
