/**
 * Checked and canonical handoff wire codecs.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as S from "effect/Schema"
import type * as Digest from "effect/crypto/Digest"

import type { DocumentKeyMismatch, DocumentKeyRepeated } from "@beep/annotation/AnnotationDocument"
import { mintActivityId } from "@beep/jsonc/ActivityStart"
import type { PreimageMintError } from "@beep/jsonc/Mint"
import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import { $I } from "../internal/identity.ts"
import type { ExtractionReading } from "./HandoffModel.schema.ts"
import { ExtractionHandoff, HandoffRefused, extractionDocumentCodec } from "./HandoffModel.schema.ts"

class HandoffEnvelope extends S.Opaque<HandoffEnvelope, { readonly brand: unique symbol }>()(
  S.Struct({ document: S.Unknown, readings: S.Array(S.Tuple([S.String, S.Unknown])) }).pipe(
    $I.annotate("HandoffEnvelope", { description: "Handoff JSON before reading-key collapse." }),
    withStatics((schema) => ({ decodeUnknownEffect: S.decodeUnknownEffect(schema) }))
  )
) {}

const byKey = Order.mapInput(Order.String, (entry: readonly [string, unknown]) => entry[0])
const byCandidate = Order.mapInput(Order.Number, (reading: ExtractionReading.Encoded) => reading.candidate)

type CanonicalDocumentJson = Effect.Success<ReturnType<typeof extractionDocumentCodec.encode>>

/**
 * The canonical wire form of a handoff: its document as canonical JSON and its readings sorted.
 *
 * @category models
 */
export interface ExtractionHandoffWire extends Omit<ExtractionHandoff.Encoded, "document" | "readings"> {
  readonly document: CanonicalDocumentJson
  readonly readings: ReadonlyArray<readonly [string, ReadonlyArray<ExtractionReading.Encoded>]>
}

/**
 * Decode a handoff through its document and activity integrity checks.
 *
 * **Details**
 *
 * A repeated readings key is refused before the readings collapse into a map, the document goes through its checked
 * decode, and the activity id must be the hash of the activity's start.
 *
 * **Example** (Build the wire reader)
 *
 * ```ts
 * import * as Digest from "effect/crypto/Digest"
 * import * as Effect from "effect/Effect"
 * import * as Layer from "effect/Layer"
 * import { decodeExtractionHandoff } from "@beep/langextract/Handoff/HandoffCodec"
 *
 * const readWire = (input: unknown) =>
 *   Layer.build(Digest.layerWebCrypto).pipe(
 *     Effect.flatMap((context) => decodeExtractionHandoff(input).pipe(Effect.provideContext(context))),
 *     Effect.scoped
 *   )
 * typeof readWire // => "function"
 * ```
 *
 * @category converting
 */
export const decodeExtractionHandoff = Effect.fn("LangExtract.decodeExtractionHandoff")(function* (
  input: unknown
): Effect.fn.Return<
  ExtractionHandoff,
  S.SchemaError | HandoffRefused | DocumentKeyRepeated | DocumentKeyMismatch | PreimageMintError,
  Digest.Digest
> {
  const envelope = yield* HandoffEnvelope.decodeUnknownEffect(input)
  const keys = A.sort(
    A.map(envelope.readings, ([key]) => key),
    Order.String
  )
  const repeated = A.findFirst(A.zip(keys, A.drop(keys, 1)), ([key, next]) => (key === next ? O.some(key) : O.none()))
  if (O.isSome(repeated)) return yield* HandoffRefused.make({ reason: "ReadingsKeyRepeated", key: repeated.value })
  yield* extractionDocumentCodec.decode(envelope.document)
  const handoff = yield* ExtractionHandoff.Json.decodeUnknownEffect(input)
  const id = yield* mintActivityId(handoff.activity.start)
  if (id !== handoff.activity.id) {
    return yield* HandoffRefused.make({ reason: "ActivityIdMismatch", key: handoff.activity.id })
  }
  return handoff
})

/**
 * Encode one canonical document and sort readings by annotation id and candidate index.
 *
 * **Example** (Build the wire writer)
 *
 * ```ts
 * import { encodeExtractionHandoff } from "@beep/langextract/Handoff/HandoffCodec"
 * import type { ExtractionHandoff } from "@beep/langextract/Handoff/HandoffModel"
 *
 * const writeWire = (checked: ExtractionHandoff) => encodeExtractionHandoff(checked)
 * typeof writeWire // => "function"
 * ```
 *
 * @category converting
 */
export const encodeExtractionHandoff = Effect.fn("LangExtract.encodeExtractionHandoff")(function* (
  handoff: ExtractionHandoff
): Effect.fn.Return<ExtractionHandoffWire, S.SchemaError> {
  const encoded = yield* ExtractionHandoff.encodeEffect(handoff)
  const document = yield* extractionDocumentCodec.encode(handoff.document)
  const readings = A.map(
    A.sort(encoded.readings, byKey),
    ([key, entries]): readonly [string, ReadonlyArray<ExtractionReading.Encoded>] => [key, A.sort(entries, byCandidate)]
  )
  return {
    activity: encoded.activity,
    candidateCount: encoded.candidateCount,
    residual: encoded.residual,
    document,
    readings
  }
})
