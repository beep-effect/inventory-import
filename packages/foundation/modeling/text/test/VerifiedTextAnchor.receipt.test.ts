import { expect, expectTypeOf, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as Digest from "effect/crypto/Digest"

import { PosixPath } from "@beep/schema/PosixPath"
import { withStatics } from "@beep/schema/SchemaUtils"
import { UnknownValue } from "@beep/schema/Wire"
import { Anchored } from "@beep/text/Occurrence"
import { SourceTextDigest, SourceTextExtractor, SourceTextIdentity } from "@beep/text/SourceTextIdentity"
import { TextAnchor } from "@beep/text/TextAnchor"
import type { VerifiedTextAnchorError } from "@beep/text/VerifiedTextAnchor"
import {
  TextAnchorVerificationReceipt,
  VerifiedTextAnchor,
  VerifyTextAnchorInput,
  toTextAnchorVerificationReceipt,
  verifyTextAnchor
} from "@beep/text/VerifiedTextAnchor"

import { fcRuns } from "./support/fcRuns.ts"

const ProofJson = S.fromJsonString(VerifiedTextAnchor).pipe(
  withStatics((schema) => ({ decodeEffect: S.decodeEffect(schema) }))
)

const isProof = S.is(VerifiedTextAnchor)
const decodesAsProof = (candidate: unknown): boolean =>
  Result.isSuccess(S.decodeUnknownResult(VerifiedTextAnchor)(candidate))

const sourceText = "😀 1 U.S. 1; 1 U.S. 1"

const frozenReceipt =
  '{"anchor":{"startChar":3,"endChar":11,"quote":"1 U.S. 1"},"source":{"scopeRef":"matter:example","sourceRef":"source:example","locator":"documents/source.txt","sourceDigest":"sha256:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","textDigest":"sha256:8de1c1a5a8abb0bdb1fc6c7b77a78338e87ab823115cb2dad18003f268e5515f","extractor":{"name":"utf8","version":"1"},"normalizationVersion":"1"}}'

it.layer(Digest.layerWebCrypto, { timeout: "5 seconds" })("stored text anchor receipts", (it) => {
  it.effect(
    "writes and reads the frozen receipt JSON without changing a byte",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | VerifiedTextAnchorError, Digest.Digest> {
      const source = SourceTextIdentity.make({
        extractor: SourceTextExtractor.make({ name: "utf8", version: "1" }),
        locator: PosixPath.make("documents/source.txt"),
        normalizationVersion: "1",
        scopeRef: "matter:example",
        sourceDigest: SourceTextDigest.make(`sha256:${Str.repeat(64)("a")}`),
        sourceRef: "source:example",
        textDigest: SourceTextDigest.make("sha256:8de1c1a5a8abb0bdb1fc6c7b77a78338e87ab823115cb2dad18003f268e5515f")
      })
      const proof = yield* verifyTextAnchor(
        VerifyTextAnchorInput.make({
          anchor: TextAnchor.make({ endChar: 11, quote: "1 U.S. 1", startChar: 3 }),
          expectedSource: source,
          source,
          sourceText
        })
      )
      const receipt = toTextAnchorVerificationReceipt(proof)
      const written = yield* TextAnchorVerificationReceipt.FromJson.encodeEffect(receipt)
      expect(
        written,
        "the receipt JSON encoded before the package became @beep/text; columns, logs, events and the epistemic manifestation key hold these bytes, so the literal is never regenerated"
      ).toBe(frozenReceipt)

      const read = yield* TextAnchorVerificationReceipt.FromJson.decodeEffect(frozenReceipt)
      expect(read).toEqual(receipt)
      const rewritten = yield* TextAnchorVerificationReceipt.FromJson.encodeEffect(read)
      expect(rewritten).toBe(frozenReceipt)
    })
  )

  it.effect(
    "L1-6 a decoded receipt grants no proof without re-verification",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      S.SchemaError | VerifiedTextAnchorError | VerifiedTextAnchor,
      Digest.Digest
    > {
      const receipt = yield* TextAnchorVerificationReceipt.FromJson.decodeEffect(frozenReceipt)
      const verify = (text: string) =>
        verifyTextAnchor(
          VerifyTextAnchorInput.make({
            anchor: receipt.anchor,
            expectedSource: receipt.source,
            source: receipt.source,
            sourceText: text
          })
        )
      const proof = yield* verify(sourceText)
      expect(isProof(proof)).toBe(true)

      const anchoredJson = yield* Anchored.FromJson.encodeEffect(Anchored.make({ receipt }))
      const anchored = yield* Anchored.FromJson.decodeEffect(anchoredJson)
      const proofJson = yield* UnknownValue.FromJson.encodeEffect(proof)
      const proofReadBack = yield* UnknownValue.FromJson.decodeEffect(proofJson)
      const lookalikesThatSkippedVerification: ReadonlyArray<readonly [string, unknown]> = [
        ["decoded receipt", receipt],
        ["decoded Anchored", anchored],
        ["receipt of a decoded Anchored", anchored.receipt],
        ["own enumerable proof fields", Struct.assign({}, proof)],
        ["proof fields copied", { anchor: proof.anchor, source: proof.source }],
        ["structured clone", structuredClone(proof)],
        ["forged prototype", Object.create(Object.getPrototypeOf(proof))],
        ["proof JSON read back", proofReadBack]
      ]
      for (const [name, lookalike] of lookalikesThatSkippedVerification) {
        expect(isProof(lookalike), name).toBe(false)
        expect(decodesAsProof(lookalike), name).toBe(false)
        expect(() => Reflect.apply(toTextAnchorVerificationReceipt, undefined, [lookalike]), name).toThrow()
      }
      for (const json of [frozenReceipt, anchoredJson, proofJson]) {
        const refused = yield* Effect.flip(ProofJson.decodeEffect(json))
        assertTrue(S.isSchemaError(refused), json)
      }

      expectTypeOf<typeof receipt>().not.toExtend<Parameters<typeof toTextAnchorVerificationReceipt>[0]>()
      expectTypeOf<typeof anchored>().not.toExtend<Parameters<typeof toTextAnchorVerificationReceipt>[0]>()

      const reverified = yield* verify(sourceText)
      expect(isProof(reverified), "re-verification against the text the receipt names yields a proof").toBe(true)
      expect(toTextAnchorVerificationReceipt(reverified), "the re-verified proof's receipt is the decoded one").toEqual(
        receipt
      )
      const altered = Str.replace("😀", "😁")(sourceText)
      expect(Str.slice(3, 11)(altered), "altered text keeps its length and the quote in place").toBe(
        receipt.anchor.quote
      )
      const refusal = yield* Effect.flip(verify(altered))
      expect(refusal.reason, "re-verification against altered text is refused").toBe("StaleSource")
    })
  )

  it.effect.prop(
    "reads and rewrites any receipt without changing a byte",
    [Arbitrary.schema(TextAnchorVerificationReceipt)],
    Effect.fnUntraced(function* ([receipt]): Effect.fn.Return<void, S.SchemaError> {
      const written = yield* TextAnchorVerificationReceipt.FromJson.encodeEffect(receipt)
      const read = yield* TextAnchorVerificationReceipt.FromJson.decodeEffect(written)
      const rewritten = yield* TextAnchorVerificationReceipt.FromJson.encodeEffect(read)
      expect(rewritten).toBe(written)
    }),
    { arbitrary: fcRuns(25) }
  )
})
