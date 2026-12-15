/**
 * Synthetic admission arrows, trusted ports and requests over two claims that share one verified occurrence.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import type * as Digest from "effect/crypto/Digest"

import type { AdmissionPorts } from "@beep/epistemics/Admission"
import { GenerationFact, SourceResolution, TrustedClaimBinding, makeAdmissionArrows } from "@beep/epistemics/Admission"
import type { ClaimCoreInvalid } from "@beep/epistemics/ClaimCore"
import { ClaimLogEntry } from "@beep/epistemics/ClaimLogSchema"
import type { PreimageMintError } from "@beep/jsonc/Mint"
import { Sha256PrefixedDigest } from "@beep/schema/Sha256"
import type { OccurrenceId } from "@beep/text/Occurrence"
import { Anchored, mintOccurrenceId } from "@beep/text/Occurrence"
import {
  SourceTextDigest,
  SourceTextExtractor,
  SourceTextIdentity,
  SourceTextLocator
} from "@beep/text/SourceTextIdentity"
import { TextAnchor } from "@beep/text/TextAnchor"
import type { TextAnchorVerificationReceipt, VerifiedTextAnchorError } from "@beep/text/VerifiedTextAnchor"
import { VerifyTextAnchorInput, toTextAnchorVerificationReceipt, verifyTextAnchor } from "@beep/text/VerifiedTextAnchor"

import { Claims, Core, activity, arrows, coreAt } from "./Claims.ts"

/**
 * A synthetic claim record.
 *
 * @category models
 */
export type ClaimRecord = (typeof Claims.ClaimRecord)["Type"]

/**
 * A synthetic stored admission.
 *
 * @category models
 */
export type Admission = (typeof Claims.Admission)["Type"]

/**
 * A synthetic direct retraction.
 *
 * @category models
 */
export type Retraction = (typeof Claims.Retraction)["Type"]

/**
 * A synthetic non-authoritative stance event.
 *
 * @category models
 */
export type StanceRecord = (typeof Claims.StanceRecord)["Type"]

/**
 * Synthetic human token data, without authority.
 *
 * @category models
 */
export type Token = (typeof Claims.HumanAdmissionToken)["Type"]

/**
 * Admission arrows bound to the synthetic owner.
 *
 * @category constants
 */
export const flow = makeAdmissionArrows(Claims)

/**
 * An admission result of the synthetic owner.
 *
 * @category models
 */
export type AdmissionResult = (typeof flow.AdmissionResult)["Type"]

const sameToken = S.toEquivalence(Claims.HumanAdmissionToken)

/**
 * Explicit synthetic human token data, without authority.
 *
 * **Details**
 *
 * The actor is `human` and the scope `fixture`; `issued` is the issue time in epoch milliseconds and `nonce` the one
 * character the attestation repeats.
 *
 * @category constructors
 */
export const tokenFor = (options: {
  readonly action: string
  readonly revision: string
  readonly issued: number
  readonly nonce: string
}): Token =>
  Claims.HumanAdmissionToken.make({
    actor: "human",
    scope: "fixture",
    action: options.action,
    revision: options.revision,
    issuedAt: DateTime.makeUnsafe(options.issued),
    attestation: Sha256PrefixedDigest.make(`sha256:${Str.repeat(64)(options.nonce)}`)
  })

/**
 * Two minted claims sharing one actually verified occurrence, with the token that approves the first.
 *
 * @category models
 */
export interface Fixture {
  readonly a: ClaimRecord
  readonly b: ClaimRecord
  readonly source: SourceTextIdentity
  readonly receipt: TextAnchorVerificationReceipt
  readonly occurrence: OccurrenceId
  readonly token: Token
}

/**
 * The failures building the fixture may raise.
 *
 * @category errors
 */
export type FixtureError = VerifiedTextAnchorError | PreimageMintError | ClaimCoreInvalid

/**
 * Two minted claims sharing one actually verified occurrence.
 *
 * @category constructors
 */
export const fixture = Effect.fn("TestAdmission.fixture")(function* (): Effect.fn.Return<
  Fixture,
  FixtureError,
  Digest.Digest
> {
  const digest = SourceTextDigest.make("sha256:1e7dc6d6c16565406afd121a89164b990879f5f47695e03b9c3fd0f07395a4ca")
  const source = SourceTextIdentity.make({
    scopeRef: "fixture",
    sourceRef: "source",
    locator: SourceTextLocator.make("fixture.txt"),
    sourceDigest: digest,
    textDigest: digest,
    extractor: SourceTextExtractor.make({ name: "utf8", version: "1" }),
    normalizationVersion: "1"
  })
  const proof = yield* verifyTextAnchor(
    VerifyTextAnchorInput.make({
      expectedSource: source,
      source,
      sourceText: "fact",
      anchor: TextAnchor.make({ startChar: 0, endChar: 4, quote: "fact" })
    })
  )
  const receipt = toTextAnchorVerificationReceipt(proof)
  const occurrence = yield* mintOccurrenceId(Anchored.make({ receipt }))
  const left = Core.make(Struct.assign(coreAt({ at: 10, subject: 1 }), { supportAtCreation: HashSet.make(occurrence) }))
  const right = Core.make(
    Struct.assign(coreAt({ at: 11, subject: 2 }), { supportAtCreation: HashSet.make(occurrence) })
  )
  const leftId = yield* arrows.mint(left)
  const rightId = yield* arrows.mint(right)
  return {
    a: Claims.ClaimRecord.make({ claim: leftId, core: left }),
    b: Claims.ClaimRecord.make({ claim: rightId, core: right }),
    source,
    receipt,
    occurrence,
    token: tokenFor({ action: "approve-a", revision: "1", issued: 20, nonce: "a" })
  }
})

/**
 * Trusted immutable synthetic action state and source resolvers.
 *
 * **Details**
 *
 * `bindings` is keyed `<action>:<revision>`; an absent key is the `Missing` unavailable binding. Every source resolves
 * to `resolution`, now and at any selected time, and the only generation known is the fixture activity at time zero.
 *
 * @category constructors
 */
export const portsFor = (options: {
  readonly fixture: Fixture
  readonly bindings: HashMap.HashMap<string, TrustedClaimBinding>
  readonly tokens: ReadonlyArray<Token>
  readonly resolution: SourceResolution
}): AdmissionPorts<Admission> => ({
  authenticate: () => Effect.succeedSome("human"),
  verifyToken: (token) => Effect.succeed(A.some(options.tokens, (known) => sameToken(token, known))),
  resolveBinding: (request) =>
    options.bindings.pipe(
      HashMap.get(`${request.action}:${request.revision}`),
      O.match({
        onNone: () => Effect.succeed(TrustedClaimBinding.cases.Unavailable.make({ reason: "Missing" })),
        onSome: (binding) => Effect.succeed(binding)
      })
    ),
  generation: (id) =>
    Effect.succeed(
      HashMap.make([activity, GenerationFact.make({ activity, at: DateTime.makeUnsafe(0) })]).pipe(HashMap.get(id))
    ),
  resolveCurrent: () => Effect.succeed(options.resolution),
  resolveAt: () => Effect.succeed(options.resolution)
})

const basePorts = (value: Fixture): AdmissionPorts<Admission> =>
  portsFor({
    fixture: value,
    tokens: [value.token],
    resolution: SourceResolution.cases.Resolved.make({ source: value.source, text: "fact" }),
    bindings: HashMap.make([
      "approve-a:1",
      TrustedClaimBinding.cases.Claim.make({ claim: value.a.claim, clearsRetraction: O.none() })
    ])
  })

/**
 * An explicit admission request of the first claim at time 30.
 *
 * @category constructors
 */
export const requestFor = (value: Fixture) => ({
  record: value.a,
  actor: value.token.actor,
  action: value.token.action,
  revision: value.token.revision,
  scope: value.token.scope,
  token: value.token,
  grounding: [value.receipt],
  at: DateTime.makeUnsafe(30),
  clears: O.none<Retraction>(),
  ports: basePorts(value)
})

/**
 * The checked fixtures' projection log at an explicit native generation end of zero.
 *
 * @category constructors
 */
export const logOf = (records: ReadonlyArray<ClaimRecord>): Array<ClaimLogEntry> =>
  A.map(records, (record) =>
    ClaimLogEntry.make({
      claim: record.claim,
      scope: record.core.scope,
      logicalKey: record.core.logicalKey,
      supersedes: record.core.supersedes,
      derivedFrom: record.core.derivedFrom,
      knowledgeStart: record.core.knowledgeStart,
      generatedAt: DateTime.makeUnsafe(0),
      valid: record.core.valid
    })
  )

/**
 * The admission an admitted result holds; a refusal is a defect of the test.
 *
 * @category getters
 */
export const accepted = (result: AdmissionResult): Effect.Effect<Admission> =>
  flow.AdmissionResult.match(result, {
    Admitted: (admitted) => Effect.succeed(admitted.admission),
    Refused: (refused) => Effect.die(refused.refusal)
  })

/**
 * The tag of an admission result: `Admitted`, or the refusal's tag.
 *
 * @category getters
 */
export const tagOf = (result: AdmissionResult): string =>
  flow.AdmissionResult.match(result, {
    Admitted: () => "Admitted",
    Refused: (refused) => refused.refusal._tag
  })
