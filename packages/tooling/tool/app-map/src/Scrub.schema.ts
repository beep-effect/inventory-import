/**
 * Captures enter in memory. The failure identifies only an output slot, byte offset and digest.
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as CliError from "effect/cli/CliError"

import { $I } from "./internal/identity.ts"

/**
 * What one recorded stream row carries: an event-source message, or a socket frame sent or received
 *
 * @category models
 */
export const StreamKind = S.Literals(["EventSource", "SocketSent", "SocketReceived"]).pipe(
  $I.annotate("StreamKind", {
    description: "What one recorded stream row carries: an event-source message, or a socket frame sent or received"
  })
)
export type StreamKind = typeof StreamKind.Type
export declare namespace StreamKind {
  /**
   * The words a stream row stores.
   *
   * @category models
   */
  export type Encoded = "EventSource" | "SocketSent" | "SocketReceived"
}

/**
 * HAR entries, stream texts and session-held secret values
 *
 * **Details**
 *
 * The capture owner supplies the full secret list in memory.
 *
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

/**
 * A session value survived scrubbing
 *
 * **Details**
 *
 * The report identifies the withheld output by its file, byte offset and digest.
 *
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
  /** Identify the withheld bytes without including the matching value. */
  override get message(): string {
    return `Withheld ${this.file} at byte ${this.offset} (SHA-256 ${this.sha256})`
  }

  /** The safe diagnostic rendered by the CLI on standard error. */
  override get [CliError.userMessage](): string {
    return this.message
  }
}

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
