/**
 * Runtime-neutral secret scrub service; raw input is retained only during the transformation.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Clock from "effect/Clock"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Result from "effect/Result"

import * as Bank from "@beep/schema/CredentialPatternBank"

import { $I } from "../internal/identity.ts"
import type { SecretScrubInput } from "./SecretScrub.schema.ts"
import {
  SecretCategoryCount,
  SecretCoverage,
  SecretEvidence,
  SecretEvidenceState,
  SecretResidue,
  SecretRetentionRecord,
  SecretScrubProof,
  SecretScrubResult
} from "./SecretScrub.schema.ts"

/**
 * The scrub service's one operation: mask an authorized text and return its non-secret proof.
 *
 * **Example** (Implement the shape with the bank)
 *
 * ```ts
 * import type { SecretScrubServiceShape } from "@beep/file-processing/SecretScrub/SecretScrubService"
 * import { scrubSecretText } from "@beep/file-processing/SecretScrub/SecretScrubService"
 *
 * const shape: SecretScrubServiceShape = { scrub: scrubSecretText }
 * shape.scrub === scrubSecretText // => true
 * ```
 *
 * @category services
 */
export interface SecretScrubServiceShape {
  readonly scrub: (input: SecretScrubInput) => Effect.Effect<SecretScrubResult>
}

/**
 * Explicit scrub service boundary with no secret resolver, storage, tool or egress capability.
 *
 * **Example** (Scrub through the service)
 *
 * ```ts
 * import { SecretScrubInput } from "@beep/file-processing/SecretScrub/SecretScrub"
 * import { SecretScrubLive, SecretScrubService } from "@beep/file-processing/SecretScrub/SecretScrubService"
 * import * as Effect from "effect/Effect"
 *
 * const result = SecretScrubService.pipe(
 *   Effect.flatMap((service) => service.scrub(SecretScrubInput.make({ text: "public text" }))),
 *   Effect.provide(SecretScrubLive),
 *   Effect.runSync
 * )
 * result.sanitizedText // => "public text"
 * ```
 *
 * @category services
 */
export class SecretScrubService extends Context.Service<SecretScrubService, SecretScrubServiceShape>()(
  $I.id("SecretScrubService")
) {}

const residueOf = (input: { readonly unresolved: boolean; readonly residuePresent: boolean }): SecretResidue =>
  input.unresolved ? "Unresolved" : input.residuePresent ? "Present" : "Clear"

type CategoryCounts = HashMap.HashMap<Bank.CredentialCategory, number>

const incrementCount: {
  (match: Bank.CredentialMatch): (acc: CategoryCounts) => CategoryCounts
  (acc: CategoryCounts, match: Bank.CredentialMatch): CategoryCounts
} = dual(2, (acc: CategoryCounts, match: Bank.CredentialMatch): CategoryCounts =>
  SecretEvidenceState.is.residue(match.state)
    ? acc
    : HashMap.modifyAt(
        acc,
        match.category,
        O.match({
          onNone: () => O.some(1),
          onSome: (count) => O.some(count + 1)
        })
      )
)

const countsInBankOrder = (counts: CategoryCounts): ReadonlyArray<SecretCategoryCount> =>
  A.filterMap(Bank.CredentialCategory.literals, (category) =>
    counts.pipe(
      HashMap.get(category),
      O.match({
        onNone: () => Result.failVoid,
        onSome: (count) => Result.succeed(SecretCategoryCount.make({ category, count }))
      })
    )
  )

const evidenceOf = (input: {
  readonly match: Bank.CredentialMatch
  readonly retention: SecretRetentionRecord
}): SecretEvidence =>
  SecretEvidence.make({
    category: input.match.category,
    ruleVersion: input.match.ruleVersion,
    start: input.match.start,
    end: input.match.end,
    state: input.match.state,
    bankVersion: Bank.credentialPatternBankVersion,
    count: 1,
    // literal-case: the credential pattern bank's mask, the exact text written into sanitized output
    mask: "[REDACTED]",
    retention: input.retention
  })

/**
 * Apply the canonical bank, mask all detected extents and return non-secret proof.
 *
 * **Details**
 *
 * Counts read the original input and leave residue matches out; evidence lists every match with its state.
 *
 * **Example** (Scrub public text)
 *
 * ```ts
 * import { SecretScrubInput } from "@beep/file-processing/SecretScrub/SecretScrub"
 * import { scrubSecretText } from "@beep/file-processing/SecretScrub/SecretScrubService"
 * import * as Effect from "effect/Effect"
 *
 * const result = Effect.runSync(scrubSecretText(SecretScrubInput.make({ text: "public text" })))
 * result.proof.counts // => []
 * result.residue // => "Clear"
 * ```
 *
 * @category programs
 */
export const scrubSecretText: (input: SecretScrubInput) => Effect.Effect<SecretScrubResult> = Effect.fn(
  "SecretScrub.scrubSecretText"
)(function* (input): Effect.fn.Return<SecretScrubResult> {
  const createdAtEpochMillis = yield* Clock.currentTimeMillis
  const matches = Bank.detectCredentials(input.text)
  const sanitizedText = Bank.maskCredentialMatches(input.text, matches)
  const unresolved = A.some(matches, (match) => SecretEvidenceState.is.unresolved(match.state))
  const residuePresent =
    A.some(matches, (match) => SecretEvidenceState.is.residue(match.state)) ||
    A.isReadonlyArrayNonEmpty(Bank.detectCredentials(sanitizedText))
  const residue = residueOf({ unresolved, residuePresent })
  const safeForPrompt = SecretCoverage.is.Known(input.coverage) && SecretResidue.is.Clear(residue)
  const retention = SecretRetentionRecord.make({
    retentionClass: "ScrubProof",
    createdAtEpochMillis,
    purposeResolved: false,
    pinned: false
  })
  const counts = A.reduce(matches, HashMap.empty<Bank.CredentialCategory, number>(), incrementCount)
  return SecretScrubResult.make({
    sanitizedText,
    coverage: input.coverage,
    residue,
    safeForPrompt,
    proof: SecretScrubProof.make({
      bankVersion: Bank.credentialPatternBankVersion,
      counts: countsInBankOrder(counts),
      evidence: A.map(matches, (match) => evidenceOf({ match, retention })),
      transientRaw: SecretRetentionRecord.make({
        retentionClass: "TransientRaw",
        createdAtEpochMillis,
        purposeResolved: safeForPrompt,
        pinned: false
      }),
      audit: SecretRetentionRecord.make({
        retentionClass: "Audit",
        createdAtEpochMillis,
        purposeResolved: false,
        pinned: false
      })
    })
  })
})

const scrub: SecretScrubServiceShape["scrub"] = scrubSecretText

/**
 * Pure local bank implementation of the scrub contract; the clock remains injectable.
 *
 * **Example** (Provide the service)
 *
 * ```ts
 * import { SecretScrubInput } from "@beep/file-processing/SecretScrub/SecretScrub"
 * import { SecretScrubLive, SecretScrubService } from "@beep/file-processing/SecretScrub/SecretScrubService"
 * import * as Effect from "effect/Effect"
 *
 * const safe = SecretScrubService.pipe(
 *   Effect.flatMap((service) => service.scrub(SecretScrubInput.make({ text: "public text", coverage: "Unknown" }))),
 *   Effect.map((result) => result.safeForPrompt),
 *   Effect.provide(SecretScrubLive),
 *   Effect.runSync
 * )
 * safe // => false
 * ```
 *
 * @category layers
 */
export const SecretScrubLive: Layer.Layer<SecretScrubService> = Layer.succeed(
  SecretScrubService,
  SecretScrubService.of({ scrub })
)
