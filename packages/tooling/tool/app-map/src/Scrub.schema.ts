/**
 * Captures enter in memory. The failure identifies only an output slot, byte offset and digest.
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as CliError from "effect/cli/CliError"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "./internal/identity.ts"

/**
 * What one recorded stream row carries: an event-source message, or a socket frame sent or received
 *
 * @see {@link StreamKind.Encoded} for the input alternatives including `"EventSource"` and `"SocketSent"`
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
   * @see {@link StreamKind} for the schema that distinguishes the cases including `"EventSource"` and `"SocketSent"`
   * @category models
   */
  export type Encoded = "EventSource" | "SocketSent" | "SocketReceived"
}

// literal-case: captures recorded before the stream kinds were PascalCase carry these spellings
const PriorStreamKind = S.Literals(["event-source", "socket-sent", "socket-received"])
type PriorStreamKind = typeof PriorStreamKind.Type
const kindOf = {
  EventSource: "EventSource",
  SocketSent: "SocketSent",
  SocketReceived: "SocketReceived",
  "event-source": "EventSource",
  "socket-sent": "SocketSent",
  "socket-received": "SocketReceived"
} as const

/**
 * A stream row's kind as a capture on disk spells it, the earlier lowercase words included
 *
 * @see {@link RecordedStreamKind.Encoded} for the input alternatives including `StreamKind.Encoded` and `"event-source"`
 * @see {@link StreamKind} for the current names that older spellings decode to
 * @category models
 */
export const RecordedStreamKind = S.Union([StreamKind, PriorStreamKind]).pipe(
  S.decodeTo(
    StreamKind,
    SchemaTransformation.transform({
      decode: (kind) => kindOf[kind],
      encode: (kind): StreamKind | PriorStreamKind => kind
    })
  ),
  $I.annotate("RecordedStreamKind", {
    description: "A stream row's kind as a capture on disk spells it, the earlier lowercase words included"
  })
)
export type RecordedStreamKind = typeof RecordedStreamKind.Type
export declare namespace RecordedStreamKind {
  /**
   * The words a capture on disk may store.
   *
   * @see {@link RecordedStreamKind} for the schema that distinguishes the cases including `StreamKind.Encoded` and `"event-source"`
   * @category models
   */
  export type Encoded = StreamKind.Encoded | "event-source" | "socket-sent" | "socket-received"
}

/**
 * HAR entries, stream texts and session-held secret values
 *
 * **Details**
 *
 * The capture owner supplies the full secret list in memory.
 *
 * @see {@link CaptureInput.Encoded} for fields such as `har` and `streams`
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
) {
  static readonly HarFromJson = S.fromJsonString(CaptureInput.fields.har).pipe(
    withStatics((codec) => ({ decodeEffect: S.decodeEffect(codec) }))
  )

  static readonly SecretInventoryFromJson = S.fromJsonString(S.Struct({ secrets: CaptureInput.fields.secrets })).pipe(
    withStatics((codec) => ({ decodeEffect: S.decodeEffect(codec) }))
  )

  static readonly FromJson = S.fromJsonString(CaptureInput).pipe(
    withStatics((codec) => ({
      decodeEffect: S.decodeEffect(codec)
    }))
  )
}

/**
 * A session value survived scrubbing
 *
 * **Details**
 *
 * The report identifies the withheld output by its file, byte offset and digest.
 *
 * @see {@link ScrubHit.Encoded} for fields such as `_tag` and `file`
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

  static readonly decodeEffect = S.decodeEffect(ScrubHit)
  static readonly encodeEffect = S.encodeEffect(ScrubHit)
  static readonly is = S.is(ScrubHit)
}

export declare namespace CaptureInput {
  /**
   * Fields carried by the encoded representation.
   *
   * @see {@link CaptureInput} for the schema that checks `har`, `streams` and `secrets`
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
   * @see {@link ScrubHit} for the schema that checks fields such as `_tag` and `file`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "ScrubHit"
    readonly file: string
    readonly offset: number
    readonly sha256: string
  }
}
