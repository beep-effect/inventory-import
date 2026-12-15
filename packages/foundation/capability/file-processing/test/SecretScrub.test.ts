/**
 * The scrub masks every fixture's secrets, keeps canaries out of its proof, logs and spans, admits prompt text only
 * from a consistent clean result, and decides retention on the ratified deadlines.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import { assertFalse, assertNone, assertTrue, strictEqual } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Clock from "effect/Clock"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import { constTrue } from "effect/Function"
import * as Logger from "effect/Logger"
import * as MutableRef from "effect/MutableRef"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import type * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as Tracer from "effect/Tracer"
import * as TestClock from "effect/testing/TestClock"

import {
  SecretCategoryCount,
  SecretEvidence,
  SecretRetentionClass,
  SecretRetentionRecord,
  SecretScrubInput,
  SecretScrubResult
} from "@beep/file-processing/SecretScrub/SecretScrub"
import {
  isSecretPurgeEligible,
  promptTextFromScrub,
  secretRetentionDeadline
} from "@beep/file-processing/SecretScrub/SecretScrubPolicy"
import { scrubSecretText } from "@beep/file-processing/SecretScrub/SecretScrubService"
import * as Bank from "@beep/schema/CredentialPatternBank"
import { UnknownValue } from "@beep/schema/Wire"

import type { SecretScrubFixture } from "./fixtures/SecretScrub.fixtures.ts"
import { canaryBuilders, secretScrubFixtures } from "./fixtures/SecretScrub.fixtures.ts"
import { countCanaries } from "./support/CanaryScan.ts"

const evidenceStaysNonSecret = (input: { readonly evidence: SecretEvidence; readonly text: string }): boolean =>
  Num.between(input.evidence.end, { minimum: input.evidence.start, maximum: Str.length(input.text) }) &&
  input.evidence.mask === "[REDACTED]" &&
  input.evidence.ruleVersion === "v1" &&
  SecretRetentionClass.is.ScrubProof(input.evidence.retention.retentionClass) &&
  !("quote" in input.evidence) &&
  !("text" in input.evidence)

const checkFixture = Effect.fnUntraced(function* (fixture: SecretScrubFixture): Effect.fn.Return<void, S.SchemaError> {
  const messages = MutableRef.make<ReadonlyArray<unknown>>(A.empty())
  const spans = MutableRef.make<ReadonlyArray<Tracer.Span>>(A.empty())
  const logger = Logger.make<unknown, void>((options) => {
    MutableRef.update(messages, A.append(options.message))
  })
  const tracer = Tracer.make({
    span(options) {
      const span = Tracer.nativeTracer.span(options)
      MutableRef.update(spans, A.append(span))
      return span
    }
  })
  const result = yield* scrubSecretText(
    SecretScrubInput.make({ text: fixture.text, coverage: fixture.inputCoverage })
  ).pipe(Effect.withLogger(logger), Effect.withTracer(tracer))

  assertTrue(
    result.sanitizedText === fixture.expected.sanitizedText,
    "boolean comparisons keep assertion failures from serializing transient input"
  )
  const actualCounts = yield* SecretCategoryCount.Collection.FromJson.encodeEffect(result.proof.counts)
  const expectedCounts = yield* SecretCategoryCount.Collection.FromJson.encodeEffect(
    A.map(fixture.expected.categories, (count) =>
      SecretCategoryCount.make({ category: count.category, count: count.count })
    )
  )
  assertTrue(actualCounts === expectedCounts)
  strictEqual(result.coverage, fixture.expected.coverage)
  strictEqual(result.residue, fixture.expected.residue)
  strictEqual(result.safeForPrompt, fixture.expected.safeForPrompt)
  strictEqual(O.isSome(promptTextFromScrub(result)), fixture.expected.safeForPrompt)
  assertTrue(SecretScrubResult.is(result))
  assertTrue(result.proof.bankVersion === Bank.credentialPatternBankVersion)
  assertTrue(A.every(result.proof.evidence, (evidence) => evidenceStaysNonSecret({ evidence, text: fixture.text })))

  const encodedResult = yield* SecretScrubResult.FromJson.encodeEffect(result)
  strictEqual(countCanaries(encodedResult, canaryBuilders), fixture.expected.persistenceCanaryCount)
  const encodedEvidence = yield* SecretEvidence.Collection.FromJson.encodeEffect(result.proof.evidence)
  strictEqual(countCanaries(encodedEvidence, canaryBuilders), 0)
  const encodedMessages = yield* UnknownValue.FromJson.encodeEffect(MutableRef.get(messages))
  strictEqual(countCanaries(encodedMessages, canaryBuilders), fixture.expected.logCanaryCount)
  const encodedSpans = yield* UnknownValue.FromJson.encodeEffect(
    spans.pipe(
      MutableRef.get,
      A.map((span) => ({
        name: span.name,
        attributes: A.fromIterable(span.attributes),
        status: span.status._tag
      }))
    )
  )
  strictEqual(countCanaries(encodedSpans, canaryBuilders), 0)

  if (fixture.id === "action-enabling-public-denied") {
    assertTrue(
      result.safeForPrompt && !fixture.expected.actionAuthorized,
      "the paired action policy is independent of the admission capability"
    )
  }
  if (fixture.id === "unknown-action-allowed") {
    assertTrue(!result.safeForPrompt && fixture.expected.actionAuthorized)
  }
})

describe("secret scrub proof and prompt admission", () => {
  for (const fixture of secretScrubFixtures()) {
    it.effect(
      fixture.id,
      Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
        yield* checkFixture(fixture)
      })
    )
  }

  it.effect(
    "rejects inconsistent results even when the claimed boolean is true",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const clean = yield* scrubSecretText(SecretScrubInput.make({ text: "public text" }))
      const forged = SecretScrubResult.make(
        Struct.assign(clean, { sanitizedText: `API_KEY=${A.headNonEmpty(canaryBuilders)()}` })
      )
      for (const result of [
        forged,
        SecretScrubResult.make(Struct.assign(clean, { coverage: "Unknown" as const })),
        SecretScrubResult.make(Struct.assign(clean, { residue: "Present" as const })),
        SecretScrubResult.make(Struct.assign(clean, { safeForPrompt: false }))
      ]) {
        promptTextFromScrub(result).pipe(O.map(constTrue), assertNone)
      }
    })
  )
})

const retentionRecord = (options: {
  readonly retentionClass: SecretRetentionClass
  readonly purposeResolved: boolean
  readonly pinned: boolean
}): SecretRetentionRecord =>
  SecretRetentionRecord.make({
    retentionClass: options.retentionClass,
    createdAtEpochMillis: 0,
    purposeResolved: options.purposeResolved,
    pinned: options.pinned
  })

const unresolved = (retentionClass: SecretRetentionClass): SecretRetentionRecord =>
  retentionRecord({ retentionClass, purposeResolved: false, pinned: false })

describe("ratified secret retention decisions", () => {
  it.prop(
    "resolved raw is always purgeable and pinned proof is retained",
    [Arbitrary.schema(SecretRetentionRecord)],
    ([record]) => {
      const raw = SecretRetentionRecord.make(
        Struct.assign(record, { retentionClass: "TransientRaw" as const, purposeResolved: true })
      )
      const proof = SecretRetentionRecord.make(
        Struct.assign(record, { retentionClass: "ScrubProof" as const, pinned: true })
      )
      assertTrue(isSecretPurgeEligible(raw, record.createdAtEpochMillis))
      assertFalse(isSecretPurgeEligible(proof, secretRetentionDeadline(proof)))
    }
  )

  it.effect(
    "uses TestClock at raw/proof deadlines and honors purpose and pins",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      yield* TestClock.setTime(0)
      const resolvedRaw = retentionRecord({ retentionClass: "TransientRaw", purposeResolved: true, pinned: false })
      const start = yield* Clock.currentTimeMillis
      assertTrue(isSecretPurgeEligible(resolvedRaw, start))
      yield* TestClock.adjust(Duration.days(7))
      const rawDeadline = yield* Clock.currentTimeMillis
      assertFalse(isSecretPurgeEligible(unresolved("TransientRaw"), rawDeadline - 1))
      assertTrue(isSecretPurgeEligible(unresolved("TransientRaw"), rawDeadline))
      assertFalse(isSecretPurgeEligible(unresolved("ScrubProof"), rawDeadline))
      yield* TestClock.adjust(Duration.days(23))
      const proofDeadline = yield* Clock.currentTimeMillis
      assertFalse(isSecretPurgeEligible(proofDeadline - 1)(unresolved("ScrubProof")))
      assertTrue(isSecretPurgeEligible(unresolved("ScrubProof"), proofDeadline))
      assertFalse(
        isSecretPurgeEligible(
          retentionRecord({ retentionClass: "ScrubProof", purposeResolved: false, pinned: true }),
          proofDeadline
        )
      )
    })
  )

  it.effect(
    "uses twelve calendar months across a leap year",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const leapDay2024Utc = 1_709_164_800_000
      const feb28In2025Utc = 1_740_700_800_000
      const record = SecretRetentionRecord.make({
        retentionClass: "Audit",
        createdAtEpochMillis: leapDay2024Utc,
        purposeResolved: false,
        pinned: true
      })
      yield* TestClock.setTime(feb28In2025Utc - 1)
      strictEqual(secretRetentionDeadline(record), feb28In2025Utc)
      const beforeDeadline = yield* Clock.currentTimeMillis
      assertFalse(isSecretPurgeEligible(record, beforeDeadline))
      yield* TestClock.adjust(1)
      const atDeadline = yield* Clock.currentTimeMillis
      assertTrue(isSecretPurgeEligible(record, atDeadline))
    })
  )
})
