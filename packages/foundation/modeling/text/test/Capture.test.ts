import { describe, expect, it } from "@effect/vitest"
import { assertSuccess, assertTrue } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as Digest from "effect/crypto/Digest"

import type { PreimageMintError } from "@beep/jsonc/Mint"
import { sourceFor, textDigestOf, wellFormedTextWith } from "@beep/text/Arbitrary"
import { CaptureId, CapturePreimage, mintCaptureId } from "@beep/text/Capture"
import { OccurrencePreimage } from "@beep/text/Occurrence"
import { SourceTextExtractor, SourceTextIdentity, SourceTextLocator } from "@beep/text/SourceTextIdentity"

import { fcRuns } from "./support/fcRuns.ts"
import { sha256 } from "./support/generators.ts"
import { citationSource } from "./support/goldens.ts"

const runs = { arbitrary: fcRuns(100) }

const mintSync = CapturePreimage.mintResult(sha256)

const digestOf = textDigestOf(sha256)

const CaptureJson = S.fromJsonString(SourceTextIdentity)

const goldenId = CaptureId.make("sha256:c7f8616c75be6548d508e2e6a071d3400673dd915454e7e90d97f26bb967eed6")

const captureCase = Arbitrary.flatMap(wellFormedTextWith({ minLength: 1, maxLength: 40 }), ({ text }) =>
  sourceFor(sha256)(text)
)

const saltArbitrary = Arbitrary.map(wellFormedTextWith({ minLength: 1, maxLength: 6 }), ({ text }) => text)

type Fields = Partial<SourceTextIdentity>

const withFields: {
  (fields: Fields): (source: SourceTextIdentity) => SourceTextIdentity
  (source: SourceTextIdentity, fields: Fields): SourceTextIdentity
} = dual(2, (source: SourceTextIdentity, fields: Fields): SourceTextIdentity =>
  SourceTextIdentity.make(Object.assign({}, source, fields))
)

const singlePreimageFieldChanges: ReadonlyArray<
  readonly [string, (source: SourceTextIdentity, salt: string) => SourceTextIdentity]
> = [
  ["scopeRef", (source, salt) => withFields(source, { scopeRef: `${source.scopeRef}${salt}` })],
  ["sourceRef", (source, salt) => withFields(source, { sourceRef: `${source.sourceRef}${salt}` })],
  [
    "locator",
    (source, salt) =>
      withFields(source, { locator: SourceTextLocator.make(`${source.locator}/${Str.replaceAll("\\", "/")(salt)}`) })
  ],
  ["sourceDigest", (source, salt) => withFields(source, { sourceDigest: digestOf(`${source.sourceDigest}${salt}`) })],
  ["textDigest", (source, salt) => withFields(source, { textDigest: digestOf(`${source.textDigest}${salt}`) })],
  [
    "extractor name",
    (source, salt) =>
      withFields(source, {
        extractor: SourceTextExtractor.make(
          Struct.assign(source.extractor, { name: `${source.extractor.name}${salt}` })
        )
      })
  ],
  [
    "extractor version",
    (source, salt) =>
      withFields(source, {
        extractor: SourceTextExtractor.make(
          Struct.assign(source.extractor, { version: `${source.extractor.version}${salt}` })
        )
      })
  ],
  [
    "normalizationVersion",
    (source, salt) => withFields(source, { normalizationVersion: `${source.normalizationVersion}${salt}` })
  ]
]

describe("@beep/text CaptureId", () => {
  it("accepts only sha256-prefixed capture ids", () => {
    assertTrue(S.is(CaptureId)(goldenId))
    expect(A.filter(["c7f8616c", `cm1:${Str.slice(7)(goldenId)}`], S.is(CaptureId))).toEqual([])
  })

  it("encodes the eight fields of a capture in the order of the occurrence preimage", () => {
    assertSuccess(S.encodeResult(CapturePreimage.schema)(citationSource), CapturePreimage.golden.preimage)
    expect(CapturePreimage.golden.preimage).toEqual(A.take(OccurrencePreimage.golden.preimage, 8))
    assertSuccess(S.decodeResult(CapturePreimage.schema)(CapturePreimage.golden.preimage), citationSource)
  })
})

it.layer(Digest.layerWebCrypto, { timeout: "10 seconds" })("@beep/text capture minting", (it) => {
  it.effect(
    "mints the capture golden through the Digest service and the sync twin",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PreimageMintError, Digest.Digest> {
      const id = yield* mintCaptureId(citationSource)
      expect(id).toBe(goldenId)
      assertSuccess(mintSync(citationSource), goldenId)
    })
  )

  it.effect(
    "gives equal text bytes in two scopes two capture ids",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PreimageMintError, Digest.Digest> {
      const other = withFields(citationSource, { scopeRef: "matter:other" })
      expect(other.textDigest).toBe(citationSource.textDigest)
      const ids = yield* Effect.forEach([citationSource, other], mintCaptureId, { concurrency: 1 })
      expect(HashSet.size(HashSet.fromIterable(ids))).toBe(2)
    })
  )

  it.effect.prop(
    "agrees with the sync twin and survives serialization",
    [captureCase],
    Effect.fnUntraced(function* ([source]): Effect.fn.Return<void, PreimageMintError, Digest.Digest> {
      const id = yield* mintCaptureId(source)
      assertSuccess(mintSync(source), id)
      const reread = yield* S.encodeEffect(CaptureJson)(source).pipe(Effect.flatMap(S.decodeEffect(CaptureJson)))
      const rereadId = yield* mintCaptureId(reread)
      expect(rereadId).toBe(id)
    }),
    runs
  )

  it.effect.prop(
    "changes when any one of the eight fields changes",
    [captureCase, saltArbitrary],
    Effect.fnUntraced(function* ([source, salt]): Effect.fn.Return<void, PreimageMintError, Digest.Digest> {
      const id = yield* mintCaptureId(source)
      for (const [field, change] of singlePreimageFieldChanges) {
        const changed = yield* mintCaptureId(change(source, salt))
        expect(changed, field).not.toBe(id)
      }
    }),
    runs
  )
})
