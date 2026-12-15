import { expect, it } from "@effect/vitest"
import { assertEquals, assertNone, assertSome, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as Digest from "effect/crypto/Digest"

import type { AdmissionPorts } from "@beep/epistemics/Admission"
import {
  AdmissionRefused,
  ClaimEligibility,
  ClaimViewResult,
  SourceResolution,
  TrustedClaimBinding
} from "@beep/epistemics/Admission"
import { ClaimId } from "@beep/epistemics/ClaimCoreSchema"
import { orphanedDerivations } from "@beep/epistemics/ClaimLog"
import { ClaimLogEntry } from "@beep/epistemics/ClaimLogSchema"
import type { PreimageMintError } from "@beep/jsonc/Mint"
import { withStatics } from "@beep/schema/SchemaUtils"
import { TextAnchor } from "@beep/text/TextAnchor"
import { TextAnchorVerificationReceipt } from "@beep/text/VerifiedTextAnchor"

import type { Admission, ClaimRecord, FixtureError, Retraction, StanceRecord } from "./support/Admissions.ts"
import { accepted, fixture, flow, logOf, portsFor, requestFor, tokenFor } from "./support/Admissions.ts"
import { Claims, Core, activity, arrows, coreAt } from "./support/Claims.ts"

const a = ClaimId.make(`sha256:${Str.repeat(64)("a")}`)
const b = ClaimId.make(`sha256:${Str.repeat(64)("b")}`)
const c = ClaimId.make(`sha256:${Str.repeat(64)("c")}`)
const d = ClaimId.make(`sha256:${Str.repeat(64)("d")}`)
const e = ClaimId.make(`sha256:${Str.repeat(64)("e")}`)
const f = ClaimId.make(`sha256:${Str.repeat(64)("f")}`)
const graph = HashMap.make(
  [a, HashSet.empty<ClaimId>()],
  [b, HashSet.make(a)],
  [c, HashSet.make(a)],
  [d, HashSet.make(b, c)],
  [e, HashSet.make(a, f)],
  [f, HashSet.empty<ClaimId>()]
)
const topological = [a, f, b, c, d, e]

it("L4-4 roots and partly supported claims survive while whole dead chains and diamonds flag transitively", () => {
  assertEquals(orphanedDerivations(graph, HashSet.empty()), HashSet.empty())
  assertEquals(orphanedDerivations(graph, HashSet.make(a)), HashSet.make(b, c, d))
  assertEquals(orphanedDerivations(HashSet.make(a, f))(graph), HashSet.make(b, c, d, e))
  assertEquals(orphanedDerivations(graph, HashSet.make(a, d)), HashSet.make(b, c))
  expect(HashSet.has(orphanedDerivations(graph, HashSet.make(a, f)), a)).toBe(false)
})

it.prop(
  "L4-4 coherent DAG retraction subsets equal an independent topological fixed point",
  [S.Array(S.Boolean).check(S.isMinLength(6), S.isMaxLength(6))],
  ([flags]) => {
    const retracted = HashSet.fromIterable(A.filter(topological, (_, i) => O.contains(A.get(flags, i), true)))
    const dead = A.reduce(topological, retracted, (dead, claim) =>
      HashMap.get(graph, claim).pipe(
        O.match({
          onNone: () => dead,
          onSome: (parents) =>
            !HashSet.isEmpty(parents) && HashSet.every(parents, (parent) => HashSet.has(dead, parent))
              ? HashSet.add(dead, claim)
              : dead
        })
      )
    )
    const expected = HashSet.difference(dead, retracted)
    assertEquals(orphanedDerivations(graph, retracted), expected)
    const reordered = graph.pipe(HashMap.toEntries, A.reverse, HashMap.fromIterable)
    const repeated = HashSet.fromIterable(A.appendAll(A.fromIterable(retracted), A.fromIterable(retracted)))
    assertEquals(orphanedDerivations(reordered, repeated), expected)
  }
)

const AdmissionJson = S.toCodecJson(Claims.Admission).pipe(
  withStatics((schema) => ({ decodeEffect: S.decodeEffect(schema), encodeEffect: S.encodeEffect(schema) }))
)
const utc = DateTime.makeUnsafe
const viewedOf = O.liftPredicate(ClaimViewResult.guards.Viewed)
const stanceOf = (result: ClaimViewResult) => O.flatMap(viewedOf(result), (viewed) => viewed.stance)
const eligibilityOf = (result: ClaimViewResult) => viewedOf(result).pipe(O.map((viewed) => viewed.eligibility))
const resolvedAt =
  (options: { readonly value: Effect.Success<ReturnType<typeof fixture>>; readonly missing: SourceResolution }) =>
  (request: { readonly at: DateTime.Utc }): Effect.Effect<SourceResolution> =>
    Effect.succeed(
      DateTime.toEpochMillis(request.at) === 60
        ? options.missing
        : SourceResolution.cases.Resolved.make({ source: options.value.source, text: "fact" })
    )
const viewRequest = (options: {
  readonly value: Effect.Success<ReturnType<typeof fixture>>
  readonly claim: ClaimId
  readonly records: ReadonlyArray<ClaimRecord>
  readonly admissions: ReadonlyArray<Admission>
  readonly retractions: ReadonlyArray<Retraction>
  readonly asOf: number
  readonly ports: AdmissionPorts<Admission>
}) => ({
  claim: options.claim,
  log: logOf(options.records),
  records: HashMap.fromIterable(
    A.map(options.records, (record): readonly [ClaimId, ClaimRecord] => [record.claim, record])
  ),
  admissions: options.admissions,
  retractions: options.retractions,
  stances: A.empty<StanceRecord>(),
  validSelection: HashSet.fromIterable(A.map(options.records, (record) => record.claim)),
  asOf: utc(options.asOf),
  ports: options.ports,
  historicalPorts: options.ports
})

it.layer(Digest.layerWebCrypto, { timeout: "30 seconds" })("selected-time claim eligibility", (it) => {
  it.effect(
    "L4-4 selected source denial preserves historically verified admitted stance",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, FixtureError | S.SchemaError, Digest.Digest> {
      const value = yield* fixture()
      const request = requestFor(value)
      const admitted = yield* flow.admit(request).pipe(Effect.flatMap(accepted))
      const encoded = yield* AdmissionJson.encodeEffect(admitted)
      const decoded = yield* AdmissionJson.decodeEffect(encoded)
      const result = yield* flow.viewAt(
        viewRequest({
          value,
          claim: value.a.claim,
          records: [value.a],
          admissions: [decoded],
          retractions: [],
          asOf: 50,
          ports: {
            ...request.ports,
            resolveAt: ({ at }) =>
              DateTime.toEpochMillis(at) === 30
                ? request.ports.resolveAt({ scope: request.scope, receipt: value.receipt, at })
                : Effect.succeed(SourceResolution.cases.Denied.make({}))
          }
        })
      )
      assertSome(eligibilityOf(result), ClaimEligibility.cases.Ineligible.make({ reasons: ["UnverifiedAdmission"] }))
      assertSome(stanceOf(result), "Admitted")
    })
  )

  it.effect(
    "L4-4 unavailable selected binding preserves verified history but decoded records need historical proof",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, FixtureError | S.SchemaError, Digest.Digest> {
      const value = yield* fixture()
      const request = requestFor(value)
      const admitted = yield* flow.admit(request).pipe(Effect.flatMap(accepted))
      const encoded = yield* AdmissionJson.encodeEffect(admitted)
      const decoded = yield* AdmissionJson.decodeEffect(encoded)
      const base = viewRequest({
        value,
        claim: value.a.claim,
        records: [value.a],
        admissions: [decoded],
        retractions: [],
        asOf: 50,
        ports: {
          ...request.ports,
          resolveBinding: () => Effect.succeed(TrustedClaimBinding.cases.Unavailable.make({ reason: "Stale" }))
        }
      })
      const verifiedHistory = yield* flow.viewAt({ ...base, historicalPorts: request.ports })
      assertSome(
        eligibilityOf(verifiedHistory),
        ClaimEligibility.cases.Unknown.make({ reason: "AuthorizationUnavailable" })
      )
      assertSome(stanceOf(verifiedHistory), "Admitted")
      const historicalUnavailable = yield* flow.viewAt({
        ...base,
        ports: request.ports,
        historicalPorts: base.ports
      })
      assertSome(
        eligibilityOf(historicalUnavailable),
        ClaimEligibility.cases.Unknown.make({ reason: "AuthorizationUnavailable" })
      )
      const unverifiedHistory = yield* flow.viewAt(base)
      assertSome(
        eligibilityOf(unverifiedHistory),
        ClaimEligibility.cases.Unknown.make({ reason: "AuthorizationUnavailable" })
      )
      assertNone(stanceOf(unverifiedHistory))
    })
  )

  it.effect(
    "L4-4 direct retraction preserves admitted stance, historical time excludes future events and missing snapshots stay unknown",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, FixtureError, Digest.Digest> {
      const value = yield* fixture()
      const request = requestFor(value)
      const admitted = yield* flow.admit(request).pipe(Effect.flatMap(accepted))
      const retraction = Claims.Retraction.make({
        claim: value.a.claim,
        actor: "human",
        reason: "withdrawn",
        at: utc(40)
      })
      const base = viewRequest({
        value,
        claim: value.a.claim,
        records: [value.a, value.b],
        admissions: [admitted],
        retractions: [retraction],
        asOf: 50,
        ports: request.ports
      })
      const after = yield* flow.viewAt(base)
      assertSome(eligibilityOf(after), ClaimEligibility.cases.Ineligible.make({ reasons: ["DirectRetraction"] }))
      assertSome(viewedOf(after).pipe(O.map((viewed) => viewed.directRetraction)), true)
      assertSome(stanceOf(after), "Admitted")
      const before = yield* flow.viewAt({ ...base, asOf: utc(35) })
      assertSome(eligibilityOf(before), ClaimEligibility.cases.Eligible.make({}))
      assertSome(viewedOf(before).pipe(O.map((viewed) => viewed.directRetraction)), false)
      const current = yield* Ref.make(0)
      const snapshots = yield* Ref.make(A.empty<number>())
      const counting: AdmissionPorts<Admission> = {
        ...request.ports,
        resolveCurrent: () =>
          Ref.update(current, Num.increment).pipe(
            Effect.as(SourceResolution.cases.Resolved.make({ source: value.source, text: "fact" }))
          ),
        resolveAt: ({ at }) =>
          Ref.update(snapshots, A.append(DateTime.toEpochMillis(at))).pipe(
            Effect.as(SourceResolution.cases.Unavailable.make({}))
          )
      }
      const unknown = yield* flow.viewAt({ ...base, asOf: utc(35), ports: counting, historicalPorts: counting })
      assertSome(eligibilityOf(unknown), ClaimEligibility.cases.Unknown.make({ reason: "SnapshotUnavailable" }))
      const currentReads = yield* Ref.get(current)
      const snapshotReads = yield* Ref.get(snapshots)
      expect(currentReads).toBe(0)
      expect(snapshotReads).toEqual([30, 35])
    })
  )

  it.effect(
    "L4-4 stance is unresolved without events, explicit latest events govern, and incompatible ties refuse the view",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, FixtureError, Digest.Digest> {
      const value = yield* fixture()
      const request = requestFor(value)
      const admitted = yield* flow.admit(request).pipe(Effect.flatMap(accepted))
      const base = viewRequest({
        value,
        claim: value.a.claim,
        records: [value.a],
        admissions: [],
        retractions: [],
        asOf: 50,
        ports: request.ports
      })
      const unresolved = yield* flow.viewAt(base)
      assertSome(eligibilityOf(unresolved), ClaimEligibility.cases.Ineligible.make({ reasons: ["UnresolvedStance"] }))
      const proposed = Claims.StanceRecord.cases.Proposed.make({
        claim: value.a.claim,
        generatedBy: activity,
        at: utc(45)
      })
      const verbatim = Claims.StanceRecord.cases.Verbatim.make({
        claim: value.a.claim,
        generatedBy: activity,
        at: utc(20)
      })
      const other = Claims.StanceRecord.cases.Verbatim.make({
        claim: value.b.claim,
        generatedBy: activity,
        at: utc(49)
      })
      const future = Claims.StanceRecord.cases.Verbatim.make({
        claim: value.a.claim,
        generatedBy: activity,
        at: utc(51)
      })
      const latest = yield* flow.viewAt({
        ...base,
        admissions: [admitted],
        stances: [proposed, verbatim, other, future]
      })
      assertSome(eligibilityOf(latest), ClaimEligibility.cases.Ineligible.make({ reasons: ["NotAdmitted"] }))
      assertSome(stanceOf(latest), "Proposed")
      const reversed = yield* flow.viewAt({
        ...base,
        admissions: [admitted],
        stances: [future, other, verbatim, proposed]
      })
      assertSome(eligibilityOf(reversed), ClaimEligibility.cases.Ineligible.make({ reasons: ["NotAdmitted"] }))
      assertSome(stanceOf(reversed), "Proposed")
      const tied = yield* flow.viewAt({
        ...base,
        admissions: [admitted],
        stances: [Claims.StanceRecord.cases.Proposed.make({ ...proposed, at: admitted.at })]
      })
      assertTrue(ClaimViewResult.guards.AmbiguousStance(tied))
      const counterfeit = Claims.Admission.make(
        Struct.assign(admitted, { token: tokenFor({ action: "approve-a", revision: "1", issued: 20, nonce: "f" }) })
      )
      const noAuthority = yield* flow.viewAt({ ...base, admissions: [counterfeit] })
      assertSome(eligibilityOf(noAuthority), ClaimEligibility.cases.Ineligible.make({ reasons: ["UnresolvedStance"] }))
      const malformed = Claims.Admission.make(
        Struct.assign(admitted, {
          grounding: A.make(
            TextAnchorVerificationReceipt.make(
              Struct.assign(value.receipt, { anchor: TextAnchor.make({ startChar: 0, endChar: 1, quote: "\ud800" }) })
            )
          )
        })
      )
      const noMembership = yield* flow.viewAt({ ...base, admissions: [malformed] })
      assertSome(eligibilityOf(noMembership), ClaimEligibility.cases.Ineligible.make({ reasons: ["UnresolvedStance"] }))
      const ascending = yield* flow.viewAt({ ...base, stances: [verbatim, proposed] })
      const descending = yield* flow.viewAt({ ...base, stances: [proposed, verbatim] })
      assertSome(stanceOf(ascending), "Proposed")
      assertSome(stanceOf(descending), "Proposed")
      const stale = yield* flow.viewAt({
        ...base,
        admissions: [admitted],
        historicalPorts: request.ports,
        ports: { ...request.ports, resolveAt: () => Effect.succeed(SourceResolution.cases.Stale.make({})) }
      })
      assertSome(eligibilityOf(stale), ClaimEligibility.cases.Ineligible.make({ reasons: ["UnverifiedAdmission"] }))
      const ambiguousPorts = {
        ...request.ports,
        resolveAt: () => Effect.succeed(SourceResolution.cases.Ambiguous.make({}))
      }
      const ambiguous = yield* flow.viewAt({
        ...base,
        admissions: [admitted],
        ports: ambiguousPorts,
        historicalPorts: ambiguousPorts
      })
      assertSome(eligibilityOf(ambiguous), ClaimEligibility.cases.Unknown.make({ reason: "AmbiguousGrounding" }))
      const forged = Claims.Admission.make(Struct.assign(admitted, { claim: f }))
      const skipped = yield* flow.viewAt({
        ...base,
        admissions: [forged, Claims.Admission.make(Struct.assign(admitted, { at: utc(60) }))]
      })
      assertSome(eligibilityOf(skipped), ClaimEligibility.cases.Ineligible.make({ reasons: ["UnresolvedStance"] }))
    })
  )

  it.effect(
    "L4-4 nonselected cores and invalid log, body and retraction inputs never qualify",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, FixtureError, Digest.Digest> {
      const value = yield* fixture()
      const request = requestFor(value)
      const base = viewRequest({
        value,
        claim: value.a.claim,
        records: [value.a],
        admissions: [],
        retractions: [],
        asOf: 35,
        ports: request.ports
      })
      const absent = yield* flow.viewAt({ ...base, validSelection: HashSet.empty() })
      const future = yield* flow.viewAt({ ...base, asOf: utc(5) })
      assertSome(eligibilityOf(absent), ClaimEligibility.cases.Ineligible.make({ reasons: ["NotSelected"] }))
      assertSome(eligibilityOf(future), ClaimEligibility.cases.Ineligible.make({ reasons: ["NotSelected"] }))
      const duplicate = yield* flow.viewAt({ ...base, log: A.appendAll(base.log, base.log) })
      const missing = yield* flow.viewAt({ ...base, records: HashMap.empty<ClaimId, ClaimRecord>() })
      const changedCore = Core.make(
        Struct.assign(value.a.core, { proposition: { ...value.a.core.proposition, text: "changed" } })
      )
      const changed = yield* flow.viewAt({
        ...base,
        records: HashMap.make([value.a.claim, Claims.ClaimRecord.make({ claim: value.a.claim, core: changedCore })])
      })
      const projection = yield* flow.viewAt({
        ...base,
        log: A.map(base.log, (entry) => ClaimLogEntry.make(Struct.assign(entry, { logicalKey: "other" })))
      })
      const invalidRetraction = yield* flow.viewAt({
        ...base,
        retractions: [Claims.Retraction.make({ claim: value.a.claim, actor: "human", reason: "\ud800", at: utc(34) })]
      })
      assertTrue(
        A.every([duplicate, missing, changed, projection, invalidRetraction], ClaimViewResult.guards.InvalidLog)
      )
    })
  )

  it.effect(
    "L4-4 authorized fresh readmission clears only its exact earlier retraction and equal-time or later retractions win",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, FixtureError | PreimageMintError, Digest.Digest> {
      const value = yield* fixture()
      const request = requestFor(value)
      const first = yield* flow.admit(request).pipe(Effect.flatMap(accepted))
      const prior = Claims.Retraction.make({
        claim: value.a.claim,
        actor: "human",
        reason: "withdrawn",
        at: utc(40)
      })
      const digest = yield* flow.retractionDigest(prior)
      const token = tokenFor({ action: "readmit-a", revision: "2", issued: 55, nonce: "d" })
      const early = tokenFor({ action: "readmit-a", revision: "3", issued: 30, nonce: "e" })
      const ports = portsFor({
        fixture: value,
        tokens: [value.token, token, early],
        resolution: SourceResolution.cases.Resolved.make({ source: value.source, text: "fact" }),
        bindings: HashMap.make(
          ["approve-a:1", TrustedClaimBinding.cases.Claim.make({ claim: value.a.claim, clearsRetraction: O.none() })],
          [
            "readmit-a:2",
            TrustedClaimBinding.cases.Claim.make({ claim: value.a.claim, clearsRetraction: O.some(digest) })
          ],
          [
            "readmit-a:3",
            TrustedClaimBinding.cases.Claim.make({ claim: value.a.claim, clearsRetraction: O.some(digest) })
          ]
        )
      })
      const readmission = {
        ...request,
        token,
        action: token.action,
        revision: token.revision,
        at: utc(60),
        clears: O.some(prior),
        ports
      }
      const earlyReadmission = { ...readmission, token: early, action: early.action, revision: early.revision }
      const readmitted = yield* flow.admit(readmission).pipe(Effect.flatMap(accepted))
      const base = viewRequest({
        value,
        claim: value.a.claim,
        records: [value.a],
        admissions: [first, readmitted],
        retractions: [prior],
        asOf: 65,
        ports
      })
      const live = yield* flow.viewAt(base)
      assertSome(eligibilityOf(live), ClaimEligibility.cases.Eligible.make({}))
      assertSome(viewedOf(live).pipe(O.map((viewed) => viewed.directRetraction)), false)
      const later = Claims.Retraction.make(Struct.assign(prior, { at: utc(70), reason: "again" }))
      const blocked = yield* flow.viewAt({ ...base, asOf: utc(75), retractions: [prior, later] })
      assertSome(eligibilityOf(blocked), ClaimEligibility.cases.Ineligible.make({ reasons: ["DirectRetraction"] }))
      assertSome(viewedOf(blocked).pipe(O.map((viewed) => viewed.directRetraction)), true)
      const equal = Claims.Retraction.make(Struct.assign(prior, { at: utc(60), reason: "simultaneous" }))
      const tied = yield* flow.viewAt({ ...base, asOf: utc(60), retractions: [prior, equal] })
      assertSome(eligibilityOf(tied), ClaimEligibility.cases.Ineligible.make({ reasons: ["DirectRetraction"] }))
      const historical = yield* flow.viewAt({ ...base, asOf: utc(50) })
      assertSome(eligibilityOf(historical), ClaimEligibility.cases.Ineligible.make({ reasons: ["DirectRetraction"] }))
      const unknownPorts = {
        ...ports,
        resolveAt: resolvedAt({ value, missing: SourceResolution.cases.Unavailable.make({}) })
      }
      const unknownClear = yield* flow.viewAt({ ...base, ports: unknownPorts, historicalPorts: unknownPorts })
      assertSome(eligibilityOf(unknownClear), ClaimEligibility.cases.Unknown.make({ reason: "UncertainRetraction" }))
      const stalePorts = { ...ports, resolveAt: resolvedAt({ value, missing: SourceResolution.cases.Stale.make({}) }) }
      const staleClear = yield* flow.viewAt({ ...base, ports: stalePorts, historicalPorts: stalePorts })
      assertSome(eligibilityOf(staleClear), ClaimEligibility.cases.Ineligible.make({ reasons: ["DirectRetraction"] }))
      const wrongRetraction = Claims.Retraction.make(Struct.assign(prior, { claim: value.b.claim }))
      const malformedRetraction = Claims.Retraction.make(Struct.assign(prior, { reason: "\ud800" }))
      const justAfter = yield* flow.admit({ ...earlyReadmission, at: utc(41) })
      assertTrue(flow.AdmissionResult.guards.Admitted(justAfter))
      const failures = yield* Effect.all(
        [
          flow.admit({ ...earlyReadmission, at: utc(35) }),
          flow.admit({ ...earlyReadmission, at: utc(40) }),
          flow.admit({ ...readmission, clears: O.some(wrongRetraction) }),
          flow.admit({ ...readmission, clears: O.some(malformedRetraction) })
        ],
        { concurrency: 1 }
      )
      expect(
        A.map(A.filter(failures, flow.AdmissionResult.guards.Refused), (refused) => refused.refusal)
      ).toStrictEqual(
        A.replicate(AdmissionRefused.cases.InvalidBinding.make({ claim: value.a.claim, reason: "ClearingMismatch" }), 4)
      )
      const second = Claims.Retraction.make(Struct.assign(prior, { at: utc(39), reason: "first withdrawal" }))
      const perDigest = yield* flow.viewAt({ ...base, retractions: [second, prior] })
      assertSome(eligibilityOf(perDigest), ClaimEligibility.cases.Ineligible.make({ reasons: ["DirectRetraction"] }))
      assertSome(viewedOf(perDigest).pipe(O.map((viewed) => viewed.directRetraction)), true)
    })
  )

  it.effect(
    "L4-4 wholly orphaned derivations block, partial live support survives, and child admission alone cannot clear an orphan",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, FixtureError | PreimageMintError, Digest.Digest> {
      const value = yield* fixture()
      const request = requestFor(value)
      const childCore = Core.make(
        Struct.assign(coreAt({ at: 20, subject: 3, parents: HashSet.make(value.a.claim) }), {
          supportAtCreation: HashSet.make(value.occurrence)
        })
      )
      const childId = yield* arrows.mint(childCore)
      const child = Claims.ClaimRecord.make({ claim: childId, core: childCore })
      const token = tokenFor({ action: "approve-child", revision: "1", issued: 25, nonce: "c" })
      const ports = portsFor({
        fixture: value,
        tokens: [token],
        resolution: SourceResolution.cases.Resolved.make({ source: value.source, text: "fact" }),
        bindings: HashMap.make([
          "approve-child:1",
          TrustedClaimBinding.cases.Claim.make({ claim: child.claim, clearsRetraction: O.none() })
        ])
      })
      const admitted = yield* flow
        .admit({ ...request, record: child, token, action: token.action, at: utc(30), ports })
        .pipe(Effect.flatMap(accepted))
      const prior = Claims.Retraction.make({
        claim: value.a.claim,
        actor: "human",
        reason: "withdrawn",
        at: utc(40)
      })
      const base = viewRequest({
        value,
        claim: child.claim,
        records: [value.a, value.b, child],
        admissions: [admitted],
        retractions: [prior],
        asOf: 50,
        ports
      })
      const orphan = yield* flow.viewAt(base)
      assertSome(eligibilityOf(orphan), ClaimEligibility.cases.Ineligible.make({ reasons: ["DerivedOrphan"] }))
      assertSome(viewedOf(orphan).pipe(O.map((viewed) => viewed.orphan)), true)
      const laterAdmission = Claims.Admission.make(Struct.assign(admitted, { at: utc(45) }))
      const stillOrphan = yield* flow.viewAt({ ...base, admissions: [admitted, laterAdmission] })
      assertSome(eligibilityOf(stillOrphan), ClaimEligibility.cases.Ineligible.make({ reasons: ["DerivedOrphan"] }))
      const partialCore = Core.make(
        Struct.assign(childCore, { derivedFrom: HashSet.make(value.a.claim, value.b.claim) })
      )
      const partialId = yield* arrows.mint(partialCore)
      const partial = Claims.ClaimRecord.make({ claim: partialId, core: partialCore })
      const partialPorts = {
        ...ports,
        resolveBinding: () =>
          Effect.succeed(TrustedClaimBinding.cases.Claim.make({ claim: partial.claim, clearsRetraction: O.none() }))
      }
      const partialAdmission = yield* flow
        .admit({ ...request, record: partial, token, action: token.action, ports: partialPorts })
        .pipe(Effect.flatMap(accepted))
      const live = yield* flow.viewAt(
        viewRequest({
          value,
          claim: partial.claim,
          records: [value.a, value.b, partial],
          admissions: [partialAdmission],
          retractions: [prior],
          asOf: 50,
          ports: partialPorts
        })
      )
      assertSome(eligibilityOf(live), ClaimEligibility.cases.Eligible.make({}))
      assertSome(viewedOf(live).pipe(O.map((viewed) => viewed.orphan)), false)
      const digest = yield* flow.retractionDigest(prior)
      const rootToken = tokenFor({ action: "restore-root", revision: "2", issued: 55, nonce: "d" })
      const restoredPorts = portsFor({
        fixture: value,
        tokens: [token, rootToken],
        resolution: SourceResolution.cases.Resolved.make({ source: value.source, text: "fact" }),
        bindings: HashMap.make(
          ["approve-child:1", TrustedClaimBinding.cases.Claim.make({ claim: child.claim, clearsRetraction: O.none() })],
          [
            "restore-root:2",
            TrustedClaimBinding.cases.Claim.make({ claim: value.a.claim, clearsRetraction: O.some(digest) })
          ]
        )
      })
      const restored = yield* flow
        .admit({
          ...request,
          token: rootToken,
          action: rootToken.action,
          revision: rootToken.revision,
          at: utc(60),
          clears: O.some(prior),
          ports: restoredPorts
        })
        .pipe(Effect.flatMap(accepted))
      const healedRequest = {
        ...base,
        admissions: [admitted, restored],
        asOf: utc(65),
        ports: restoredPorts,
        historicalPorts: restoredPorts
      }
      const healed = yield* flow.viewAt(healedRequest)
      assertSome(eligibilityOf(healed), ClaimEligibility.cases.Eligible.make({}))
      assertSome(viewedOf(healed).pipe(O.map((viewed) => viewed.orphan)), false)
      const uncertainPorts = {
        ...restoredPorts,
        resolveAt: resolvedAt({ value, missing: SourceResolution.cases.Unavailable.make({}) })
      }
      const uncertain = yield* flow.viewAt({ ...healedRequest, ports: uncertainPorts, historicalPorts: uncertainPorts })
      assertSome(eligibilityOf(uncertain), ClaimEligibility.cases.Unknown.make({ reason: "UncertainRetraction" }))
    })
  )
})
