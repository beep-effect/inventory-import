import { expect, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Digest from "effect/crypto/Digest"

import type { AdmissionPorts } from "@beep/epistemics/Admission"
import {
  ClaimEligibility,
  ClaimViewResult,
  GenerationFact,
  SourceResolution,
  TrustedClaimBinding
} from "@beep/epistemics/Admission"
import type { ClaimId } from "@beep/epistemics/ClaimCoreSchema"
import type { PreimageMintError } from "@beep/jsonc/Mint"

import type { Admission, ClaimRecord, FixtureError, Retraction, StanceRecord } from "./support/Admissions.ts"
import { accepted, fixture, flow, logOf, portsFor, requestFor, tagOf, tokenFor } from "./support/Admissions.ts"
import { Claims, activity } from "./support/Claims.ts"
import { $T } from "./support/identity.ts"

const utc = DateTime.makeUnsafe

class SelectedBackendError extends S.TaggedError<SelectedBackendError, { readonly brand: unique symbol }>(
  $T.id("SelectedBackendError")
)("SelectedBackendError", {}, { description: "A synthetic selected-time source backend failure." }) {}

const viewOf = (options: {
  readonly claim: ClaimId
  readonly records: ReadonlyArray<ClaimRecord>
  readonly admissions: ReadonlyArray<Admission>
  readonly retractions: ReadonlyArray<Retraction>
  readonly asOf: number
  readonly ports: AdmissionPorts<Admission, SelectedBackendError>
  readonly historicalPorts: AdmissionPorts<Admission, SelectedBackendError>
}): Effect.Effect<ClaimViewResult, SelectedBackendError, Digest.Digest> =>
  flow.viewAt({
    claim: options.claim,
    admissions: options.admissions,
    retractions: options.retractions,
    ports: options.ports,
    historicalPorts: options.historicalPorts,
    log: logOf(options.records),
    records: HashMap.fromIterable(
      A.map(options.records, (record): readonly [ClaimId, ClaimRecord] => [record.claim, record])
    ),
    stances: A.empty<StanceRecord>(),
    validSelection: HashSet.fromIterable(A.map(options.records, (record) => record.claim)),
    asOf: utc(options.asOf)
  })

it.layer(Digest.layerWebCrypto, { timeout: "30 seconds" })("admission eligibility edges", (it) => {
  it.effect(
    "L4-2 refuses an admission dated before its native generation ended",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, FixtureError, Digest.Digest> {
      const value = yield* fixture()
      const request = requestFor(value)
      const early = tokenFor({ action: "approve-a", revision: "1", issued: 1, nonce: "a" })
      const ports = {
        ...request.ports,
        verifyToken: () => Effect.succeed(true),
        generation: () => Effect.succeed(GenerationFact.makeOption({ activity, at: utc(8) }))
      }
      const result = yield* flow.admit({ ...request, token: early, at: utc(5), ports })
      expect(tagOf(result)).toBe("MissingGeneration")
      const onTime = yield* flow.admit({ ...request, token: early, at: utc(8), ports })
      expect(tagOf(onTime)).toBe("Admitted")
    })
  )

  it.effect(
    "L4-4 historically unavailable or ambiguous grounding stays unknown when the selected snapshot resolves",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, FixtureError | SelectedBackendError, Digest.Digest> {
      const value = yield* fixture()
      const request = requestFor(value)
      const admitted = yield* flow.admit(request).pipe(Effect.flatMap(accepted))
      const views = yield* Effect.forEach(
        [SourceResolution.cases.Unavailable.make({}), SourceResolution.cases.Ambiguous.make({})],
        (resolution) =>
          viewOf({
            claim: value.a.claim,
            records: [value.a],
            admissions: [admitted],
            retractions: [],
            asOf: 50,
            ports: request.ports,
            historicalPorts: { ...request.ports, resolveAt: () => Effect.succeed(resolution) }
          }),
        { concurrency: 1 }
      )
      assertTrue(A.every(views, ClaimViewResult.guards.Viewed))
      expect(views).toMatchObject([
        { eligibility: ClaimEligibility.cases.Unknown.make({ reason: "SnapshotUnavailable" }) },
        { eligibility: ClaimEligibility.cases.Unknown.make({ reason: "AmbiguousGrounding" }) }
      ])
    })
  )

  it.effect(
    "L4-4 an unavailable historical clearing binding keeps the named retraction uncertain",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      FixtureError | SelectedBackendError | S.SchemaError | PreimageMintError,
      Digest.Digest
    > {
      const value = yield* fixture()
      const request = requestFor(value)
      const first = yield* flow.admit(request).pipe(Effect.flatMap(accepted))
      const prior = Claims.Retraction.make({ claim: value.a.claim, actor: "human", reason: "withdrawn", at: utc(40) })
      const digest = yield* flow.retractionDigest(prior)
      const token = tokenFor({ action: "readmit-a", revision: "2", issued: 55, nonce: "d" })
      const approve = TrustedClaimBinding.cases.Claim.make({ claim: value.a.claim, clearsRetraction: O.none() })
      const resolution = SourceResolution.cases.Resolved.make({ source: value.source, text: "fact" })
      const ports = portsFor({
        fixture: value,
        tokens: [value.token, token],
        resolution,
        bindings: HashMap.make(
          ["approve-a:1", approve],
          [
            "readmit-a:2",
            TrustedClaimBinding.cases.Claim.make({ claim: value.a.claim, clearsRetraction: O.some(digest) })
          ]
        )
      })
      const readmitted = yield* flow
        .admit({
          ...request,
          token,
          action: token.action,
          revision: token.revision,
          at: utc(60),
          clears: O.some(prior),
          ports
        })
        .pipe(Effect.flatMap(accepted))
      const result = yield* viewOf({
        claim: value.a.claim,
        records: [value.a],
        admissions: [first, readmitted],
        retractions: [prior],
        asOf: 65,
        ports,
        historicalPorts: portsFor({
          fixture: value,
          tokens: [value.token, token],
          resolution,
          bindings: HashMap.make(["approve-a:1", approve])
        })
      })
      assertTrue(ClaimViewResult.guards.Viewed(result))
      expect(result).toMatchObject({
        eligibility: ClaimEligibility.cases.Unknown.make({ reason: "UncertainRetraction" }),
        directRetraction: false
      })
    })
  )

  it.effect(
    "L4-4 selected-time lookups for another claim's admission cannot fail the view",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, FixtureError | SelectedBackendError, Digest.Digest> {
      const value = yield* fixture()
      const token = tokenFor({ action: "approve-b", revision: "1", issued: 20, nonce: "b" })
      const ports = portsFor({
        fixture: value,
        tokens: [token],
        resolution: SourceResolution.cases.Resolved.make({ source: value.source, text: "fact" }),
        bindings: HashMap.make([
          "approve-b:1",
          TrustedClaimBinding.cases.Claim.make({ claim: value.b.claim, clearsRetraction: O.none() })
        ])
      })
      const other = yield* flow
        .admit({
          ...requestFor(value),
          record: value.b,
          token,
          action: token.action,
          revision: token.revision,
          ports
        })
        .pipe(Effect.flatMap(accepted))
      const failing = SelectedBackendError.make({})
      const result = yield* viewOf({
        claim: value.a.claim,
        records: [value.a, value.b],
        admissions: [other],
        retractions: [],
        asOf: 50,
        ports: { ...ports, resolveAt: () => Effect.fail(failing) },
        historicalPorts: ports
      })
      assertTrue(ClaimViewResult.guards.Viewed(result))
      expect(result).toMatchObject({
        eligibility: ClaimEligibility.cases.Ineligible.make({ reasons: ["UnresolvedStance"] })
      })
    })
  )

  it.effect(
    "L4-4 historical lookups for another claim's non-clearing admission cannot fail the view",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, FixtureError | SelectedBackendError, Digest.Digest> {
      const value = yield* fixture()
      const token = tokenFor({ action: "approve-b", revision: "1", issued: 20, nonce: "b" })
      const ports = portsFor({
        fixture: value,
        tokens: [token],
        resolution: SourceResolution.cases.Resolved.make({ source: value.source, text: "fact" }),
        bindings: HashMap.make([
          "approve-b:1",
          TrustedClaimBinding.cases.Claim.make({ claim: value.b.claim, clearsRetraction: O.none() })
        ])
      })
      const other = yield* flow
        .admit({
          ...requestFor(value),
          record: value.b,
          token,
          action: token.action,
          revision: token.revision,
          ports
        })
        .pipe(Effect.flatMap(accepted))
      const failing = SelectedBackendError.make({})
      const broken = {
        ...ports,
        resolveAt: () => Effect.fail(failing),
        resolveBinding: () => Effect.fail(failing)
      }
      const result = yield* viewOf({
        claim: value.a.claim,
        records: [value.a, value.b],
        admissions: [other],
        retractions: [],
        asOf: 50,
        ports: broken,
        historicalPorts: broken
      })
      assertTrue(ClaimViewResult.guards.Viewed(result))
      expect(result).toMatchObject({
        eligibility: ClaimEligibility.cases.Ineligible.make({ reasons: ["UnresolvedStance"] })
      })
    })
  )
})
