import { expect, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"

import { DocumentKeyMismatch, DocumentKeyRepeated } from "@beep/annotation/AnnotationDocument"
import { AnnotationId } from "@beep/annotation/AnnotationId"
import { TextDocument } from "@beep/annotation/Kinds"
import { JsoncFingerprint } from "@beep/jsonc/JsoncFingerprint"
import { ContentHash } from "@beep/schema/ContentHash"
import { UnknownValue } from "@beep/schema/Wire"

import { $I } from "../src/internal/identity.ts"
import { fcRuns } from "./support/fcRuns.ts"
import { codec, fixtureGeneration, fixtureParts } from "./support/fixtures.ts"
import { documentCase, runOf } from "./support/generators.ts"

const runs = { arbitrary: fcRuns(60) }

const decodeBare = S.decodeUnknownEffect(S.toCodecJson(TextDocument))

const canonical = (value: unknown) => Effect.fromResult(JsoncFingerprint.canonicalizeResult(value))

type Envelope = Effect.Success<ReturnType<typeof codec.encode>>

type AssembleError = Effect.Error<ReturnType<typeof codec.assemble>>

type DecodeError = Effect.Error<ReturnType<typeof codec.decode>>

type CanonicalError = Effect.Error<ReturnType<typeof canonical>>

class TaggedJson extends S.Opaque<TaggedJson, { readonly brand: unique symbol }>()(
  S.Struct({ _tag: S.String }).pipe($I.annotate("TaggedJson", { description: "Any JSON value with a string tag." }))
) {
  static readonly is = S.is(TaggedJson)
}

const decodeAnnotationId = S.decodeUnknownOption(AnnotationId)

const head = <Value>(values: ReadonlyArray<Value>): Value => O.getOrThrow(A.head(values))

const reversed = (envelope: Envelope): Envelope => ({
  ...envelope,
  anchors: A.reverse(envelope.anchors),
  annotations: A.reverse(envelope.annotations),
  attribution: A.map(A.reverse(envelope.attribution), ([key, generations]) => [key, A.reverse(generations)] as const)
})

const fake = ContentHash.make(`sha256:${Str.repeat(64)("f")}`)

const replaceEverywhere: {
  (from: string, to: string): (value: unknown) => unknown
  (value: unknown, from: string, to: string): unknown
} = dual(3, (value: unknown, from: string, to: string): unknown =>
  UnknownValue.FromJson.encodeResult(value).pipe(
    Result.map(Str.replaceAll(from, to)),
    Result.flatMap(UnknownValue.FromJson.decodeUnknownResult),
    Result.getOrThrow
  )
)

const keyOfKind: {
  (kind: string): (encoded: Envelope) => AnnotationId
  (encoded: Envelope, kind: string): AnnotationId
} = dual(2, (encoded: Envelope, kind: string): AnnotationId =>
  A.findFirst(encoded.annotations, ([key, value]) =>
    TaggedJson.is(value) && value._tag === kind ? decodeAnnotationId(key) : O.none()
  ).pipe(O.getOrThrow)
)

it.layer(Digest.layerWebCrypto, { timeout: "20 seconds" })("@beep/annotation document codec", (it) => {
  it.effect("keeps the bytes of the canonical fixture document", (context) =>
    codec.assemble(fixtureParts).pipe(
      Effect.flatMap(codec.encode),
      Effect.flatMap(canonical),
      Effect.flatMap((bytes) =>
        Effect.promise(() => context.expect(`${bytes}\n`).toMatchFileSnapshot("./fixtures/canonical-document-v1.jcs"))
      )
    )
  )

  it.effect(
    "decodes a reordered copy of the fixture and re-encodes it to the same bytes",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      AssembleError | DecodeError | CanonicalError | S.SchemaError,
      Digest.Digest
    > {
      const document = yield* codec.assemble(fixtureParts)
      const encoded = yield* codec.encode(document)
      const decoded = yield* codec.decode(reversed(encoded))
      expect(decoded).toEqual(document)
      const before = yield* canonical(encoded)
      const after = yield* codec.encode(decoded).pipe(Effect.flatMap(canonical))
      expect(after).toBe(before)
    })
  )

  it.effect.prop(
    "round-trips generated documents and encodes one byte form per document",
    [documentCase],
    Effect.fnUntraced(function* ([{ document }]): Effect.fn.Return<
      void,
      DecodeError | CanonicalError | S.SchemaError,
      Digest.Digest
    > {
      const encoded = yield* codec.encode(document)
      const decoded = yield* codec.decode(encoded)
      expect(decoded).toEqual(document)
      const reread = yield* codec.decode(reversed(encoded))
      const bytes = yield* Effect.forEach(
        [decoded, reread],
        (value) => codec.encode(value).pipe(Effect.flatMap(canonical)),
        {
          concurrency: 1
        }
      )
      expect(A.dedupe(bytes)).toHaveLength(1)
    }),
    runs
  )

  it.effect(
    "refuses a repeated key in each table, which the bare schema accepts",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, AssembleError | S.SchemaError, Digest.Digest> {
      const document = yield* codec.assemble(fixtureParts)
      const encoded = yield* codec.encode(document)
      const repeats = [
        ["anchors", { ...encoded, anchors: A.append(encoded.anchors, head(encoded.anchors)) }],
        ["annotations", { ...encoded, annotations: A.append(encoded.annotations, head(encoded.annotations)) }],
        ["attribution", { ...encoded, attribution: A.append(encoded.attribution, head(encoded.attribution)) }]
      ] as const
      for (const [table, repeated] of repeats) {
        const accepted = yield* decodeBare(repeated)
        expect(accepted).toEqual(document)
        const refused = yield* Effect.flip(codec.decode(repeated))
        expect(refused).toEqual(DocumentKeyRepeated.make({ table, key: head(encoded[table])[0] }))
      }
    })
  )

  it.effect(
    "refuses a key that is not the hash of its value in each table",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, AssembleError | S.SchemaError, Digest.Digest> {
      const document = yield* codec.assemble(fixtureParts)
      const encoded = yield* codec.encode(document)
      const forgedAnchorWithResolvingTargets = replaceEverywhere(encoded, head(encoded.anchors)[0], fake)
      const word = keyOfKind(encoded, "Word")
      const run = runOf({ content: word, activity: fixtureGeneration.activity })
      const forgedAnnotation = replaceEverywhere(
        replaceEverywhere(
          encoded,
          run,
          runOf({ content: AnnotationId.make(fake), activity: fixtureGeneration.activity })
        ),
        word,
        fake
      )
      const forgedRunTheSchemaSeesAsAnyBrandedHash = replaceEverywhere(encoded, run, fake)
      const cases = [
        [forgedAnchorWithResolvingTargets, "anchors"],
        [forgedAnnotation, "annotations"],
        [forgedRunTheSchemaSeesAsAnyBrandedHash, "attribution"]
      ] as const
      for (const [forged, table] of cases) {
        yield* decodeBare(forged)
        const refused = yield* Effect.flip(codec.decode(forged))
        expect(refused).toEqual(DocumentKeyMismatch.make({ table, key: fake }))
      }
    })
  )

  it.effect(
    "refuses input that is not a document envelope with the schema error",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Digest.Digest> {
      const refused = yield* Effect.flip(codec.decode({ anchors: "none" }))
      assertTrue(S.isSchemaError(refused))
    })
  )
})
