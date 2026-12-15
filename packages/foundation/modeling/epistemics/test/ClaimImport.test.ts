import { describe, expect, it } from "@effect/vitest"
import { assertNone, assertSome, assertTrue, strictEqual } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as HashSet from "effect/HashSet"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import { ValidTime } from "@beep/epistemics/Claim/ClaimModel"
import {
  ClaimImportLedger,
  ClaimImportLink,
  ClaimReference,
  MissingClaimCreationFact,
  claimReferenceKey,
  makeClaimImport
} from "@beep/epistemics/ClaimImport"
import { withStatics } from "@beep/schema/SchemaUtils"

import { fcRuns } from "./support/fcRuns.ts"
import { $T } from "./support/identity.ts"

const digest = `sha256:${Str.repeat(64)("a")}`
const claim = `sha256:${Str.repeat(64)("b")}`
const Imported = makeClaimImport({
  identity: $T,
  ledger: "kb",
  proposition: S.NonEmptyString,
  review: S.NonEmptyString,
  signals: S.NonEmptyString
})
const rowOf = (validTime: ValidTime.Encoded) => ({
  // literal-case: the stored line format's version stamp
  version: "legacy-claim-import/v1",
  ledger: "kb",
  oldId: "claim/1",
  payloadDigest: digest,
  proposition: "Synthetic proposition",
  logicalKey: "synthetic-key",
  originalKnowledge: { recordedAt: 1, expiredAt: 5 },
  validTime,
  supportRefs: ["assertion/1"],
  challengeRefs: [],
  review: "Accepted",
  signals: "none",
  missingFacts: ["scope", "generatedBy"]
})
const encodedRow = Effect.map(S.encodeEffect(ValidTime)(ValidTime.cases.Unknown.make({})), rowOf)

describe("ClaimImport", () => {
  it.effect(
    "keeps imported and native references in separate namespaces",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const imported = ClaimReference.cases.Imported.make({ ledger: "kb", oldId: "claim/1" })
      const holds = ClaimReference.cases.Imported.make({ ledger: "holds", oldId: "claim/1" })
      expect(claimReferenceKey(imported)).toBe("imported:kb:claim/1")
      expect(claimReferenceKey(holds)).not.toBe(claimReferenceKey(imported))
      const nativeId = yield* S.decodeUnknownEffect(ClaimImportLink.fields.claim)(claim)
      expect(claimReferenceKey(ClaimReference.cases.Native.make({ claim: nativeId }))).toBe(`native:${claim}`)
      assertTrue(ClaimImportLedger.is.holds("holds"))
      assertTrue(MissingClaimCreationFact.is.assertedBy("assertedBy"))
    })
  )

  it.effect(
    "round-trips a historical row with omitted predecessor and canonical missing facts",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const row = yield* encodedRow
      const decoded = yield* S.decodeUnknownEffect(Imported)(
        Struct.assign(row, { missingFacts: ["scope", "generatedBy", "scope"] })
      )
      assertNone(decoded.predecessor)
      expect(HashSet.size(decoded.missingFacts)).toBe(2)
      const encoded = yield* S.encodeEffect(Imported)(decoded)
      expect(encoded).toEqual(Struct.assign(row, { missingFacts: ["generatedBy", "scope"] }))
      const withPredecessor = yield* S.decodeUnknownEffect(Imported)(Struct.assign(row, { predecessor: "claim/0" }))
      assertSome(withPredecessor.predecessor, "claim/0")
    })
  )

  it.effect(
    "refuses an import that claims every creation fact is known",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const row = yield* encodedRow
      const exit = yield* Effect.exit(S.decodeUnknownEffect(Imported)(Struct.assign(row, { missingFacts: [] })))
      exit.pipe(Exit.isFailure, assertTrue)
      const foreignLedger = yield* Effect.exit(S.decodeUnknownEffect(Imported)(Struct.assign(row, { ledger: "holds" })))
      foreignLedger.pipe(Exit.isFailure, assertTrue)
    })
  )

  it.effect(
    "decodes an explicit import-to-core link",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const link = yield* S.decodeUnknownEffect(ClaimImportLink)({
        ledger: "holds",
        oldId: "hold@1",
        payloadDigest: digest,
        claim
      })
      expect(link.oldId).toBe("hold@1")
    })
  )
})

describe("ClaimImport properties", () => {
  const json = S.fromJsonString(ClaimReference).pipe(
    withStatics((schema) => ({ decodeEffect: S.decodeEffect(schema), encodeEffect: S.encodeEffect(schema) }))
  )
  const equivalent = S.toEquivalence(ClaimReference)
  it.effect.prop(
    "every generated claim reference survives its JSON codec with the same namespaced key",
    [Arbitrary.schema(ClaimReference)],
    Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, S.SchemaError> {
      const encoded = yield* json.encodeEffect(value)
      const decoded = yield* json.decodeEffect(encoded)
      assertTrue(equivalent(decoded, value))
      strictEqual(claimReferenceKey(decoded), claimReferenceKey(value))
    }),
    { arbitrary: fcRuns(50) }
  )
})
