import { expect, it } from "@effect/vitest"
import { assertNone, assertSome, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as Digest from "effect/crypto/Digest"

import { ValidTime } from "@beep/epistemics/Claim/ClaimModel"
import type { ClaimCoreInvalid } from "@beep/epistemics/ClaimCore"
import { ClaimId } from "@beep/epistemics/ClaimCoreSchema"
import { appendProjection, checkClaimLog, claimsAt, knowledgeInterval } from "@beep/epistemics/ClaimLog"
import { AppendResult, ClaimLogEntry, ClaimLogViolation } from "@beep/epistemics/ClaimLogSchema"
import type { PreimageMintError } from "@beep/jsonc/Mint"

import { logOf } from "./support/Admissions.ts"
import { Claims, activity, arrows, coreAt, violationsOf } from "./support/Claims.ts"

const id = (hex: string) => ClaimId.make(`sha256:${Str.repeat(64)(hex)}`)
const at = DateTime.makeUnsafe

const entry = (input: { readonly hex: string; readonly at: number; readonly subject: number }) => {
  const core = coreAt({ at: input.at, subject: input.subject })
  return ClaimLogEntry.make({
    claim: id(input.hex),
    scope: core.scope,
    logicalKey: core.logicalKey,
    supersedes: core.supersedes,
    derivedFrom: core.derivedFrom,
    knowledgeStart: core.knowledgeStart,
    generatedAt: at(0),
    valid: core.valid
  })
}

type ViolationCase = keyof typeof ClaimLogViolation.cases

const holds = (check: {
  readonly violations: ReadonlyArray<ClaimLogViolation>
  readonly key: ViolationCase
}): boolean => A.some(check.violations, ClaimLogViolation.guards[check.key])

const casesAre = (check: {
  readonly violations: ReadonlyArray<ClaimLogViolation>
  readonly keys: ReadonlyArray<ViolationCase>
}): boolean =>
  check.violations.length === check.keys.length &&
  A.every(A.zip(check.violations, check.keys), ([violation, key]) => ClaimLogViolation.guards[key](violation))

const intervals = ValidTime.cases.Interval.make({ validFrom: at(0), validTo: O.none() })

type Failure = ClaimCoreInvalid | PreimageMintError

it.layer(Digest.layerWebCrypto, { timeout: "20 seconds" })("claim append prefixes", (it) => {
  const recordAt = Effect.fnUntraced(function* (
    start: number
  ): Effect.fn.Return<InstanceType<typeof Claims.ClaimRecord>, Failure, Digest.Digest> {
    const core = coreAt({ at: start, subject: start })
    const claim = yield* arrows.mint(core)
    return Claims.ClaimRecord.make({ claim, core })
  })

  it.effect(
    "L4-1 refuses reordered, duplicate, missing-predecessor and generation-invalid supplied prefixes",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Digest.Digest> {
      const first = yield* recordAt(10)
      const second = yield* recordAt(20)
      const incoming = yield* recordAt(30)
      const missing = A.map(logOf([first]), (row) =>
        ClaimLogEntry.make(Struct.assign(row, { supersedes: O.some(second.claim) }))
      )
      const late = A.map(logOf([first]), (row) => ClaimLogEntry.make(Struct.assign(row, { generatedAt: at(100) })))
      for (const prefix of [logOf([second, first]), logOf([first, first]), missing, late]) {
        const violations = checkClaimLog(prefix)
        expect(violations.length).toBeGreaterThan(0)
        const result = yield* arrows.appendClaim({ log: prefix, record: incoming, generation: { activity, at: at(0) } })
        assertTrue(AppendResult.guards.Refused(result))
        expect(result.log).toStrictEqual(prefix)
        expect(violationsOf(result)).toEqual(violations)
      }
    })
  )

  it("L4-1 detects missing, self, cross-partition and duplicate predecessors before overwriting", () => {
    const first = entry({ hex: "1", at: 10, subject: 1 })
    const missing = ClaimLogEntry.make(Struct.assign(first, { supersedes: O.some(id("f")) }))
    assertTrue(holds({ violations: checkClaimLog([missing]), key: "SupersededMissing" }))
    const future = ClaimLogEntry.make(Struct.assign(first, { supersedes: O.some(id("2")) }))
    assertTrue(
      holds({
        violations: checkClaimLog([future, entry({ hex: "2", at: 20, subject: 1 })]),
        key: "PredecessorNotEarlier"
      })
    )
    const invalid = ClaimLogEntry.make(Struct.assign(first, { generatedAt: at(30) }))
    const child = ClaimLogEntry.make(
      Struct.assign(entry({ hex: "2", at: 20, subject: 1 }), { supersedes: O.some(first.claim) })
    )
    assertTrue(holds({ violations: checkClaimLog([invalid, child]), key: "SupersededMissing" }))
    const unchanged = [first]
    const replay = appendProjection(unchanged, first)
    expect(replay.log).toStrictEqual(unchanged)
    expect(checkClaimLog([first, first])).toHaveLength(1)
    assertTrue(casesAre({ violations: violationsOf(appendProjection([first], first)), keys: ["DuplicateId"] }))
    assertTrue(
      holds({
        violations: violationsOf(
          appendProjection([], ClaimLogEntry.make(Struct.assign(first, { supersedes: O.some(id("2")) })))
        ),
        key: "SupersededMissing"
      })
    )
    assertTrue(
      holds({
        violations: violationsOf(
          appendProjection([], ClaimLogEntry.make(Struct.assign(first, { supersedes: O.some(first.claim) })))
        ),
        key: "PredecessorNotEarlier"
      })
    )
    assertTrue(
      holds({
        violations: violationsOf(
          appendProjection(
            [first],
            ClaimLogEntry.make(
              Struct.assign(entry({ hex: "2", at: 20, subject: 2 }), { supersedes: O.some(first.claim) })
            )
          )
        ),
        key: "SupersededAcrossPartitions"
      })
    )
    assertTrue(
      holds({
        violations: violationsOf(
          appendProjection(
            [first],
            ClaimLogEntry.make(
              Struct.assign(entry({ hex: "3", at: 20, subject: 1 }), {
                scope: "other",
                supersedes: O.some(first.claim)
              })
            )
          )
        ),
        key: "SupersededAcrossPartitions"
      })
    )
  })

  it("L4-1 refuses regression, generation-after-start, a fork and a late or missing derivation parent", () => {
    const first = entry({ hex: "1", at: 20, subject: 1 })
    assertTrue(
      casesAre({
        violations: violationsOf(
          appendProjection(
            [first],
            ClaimLogEntry.make(
              Struct.assign(entry({ hex: "2", at: 10, subject: 1 }), { supersedes: O.some(first.claim) })
            )
          )
        ),
        keys: ["KnowledgeStartRegression", "StartsBeforeSuperseded"]
      })
    )
    assertTrue(
      casesAre({
        violations: violationsOf(
          appendProjection(
            [],
            ClaimLogEntry.make(Struct.assign(entry({ hex: "2", at: 10, subject: 1 }), { generatedAt: at(11) }))
          )
        ),
        keys: ["StartsBeforeGeneration"]
      })
    )
    expect(
      violationsOf(
        appendProjection(
          [first],
          ClaimLogEntry.make(
            Struct.assign(entry({ hex: "4", at: 30, subject: 1 }), { derivedFrom: HashSet.make(first.claim) })
          )
        )
      )
    ).toEqual([])
    const second = ClaimLogEntry.make(
      Struct.assign(entry({ hex: "2", at: 30, subject: 1 }), { supersedes: O.some(first.claim) })
    )
    assertTrue(
      casesAre({
        violations: violationsOf(
          appendProjection(
            [first, second],
            ClaimLogEntry.make(
              Struct.assign(entry({ hex: "3", at: 40, subject: 1 }), { supersedes: O.some(first.claim) })
            )
          )
        ),
        keys: ["SupersessionFork"]
      })
    )
    assertTrue(
      holds({
        violations: violationsOf(
          appendProjection(
            [first],
            ClaimLogEntry.make(
              Struct.assign(entry({ hex: "3", at: 10, subject: 1 }), {
                derivedFrom: HashSet.make(first.claim, id("f"))
              })
            )
          )
        ),
        key: "ParentStartsLater"
      })
    )
    assertTrue(
      casesAre({
        violations: violationsOf(
          appendProjection(
            [],
            ClaimLogEntry.make(
              Struct.assign(entry({ hex: "3", at: 10, subject: 1 }), { derivedFrom: HashSet.make(id("f")) })
            )
          )
        ),
        keys: ["ParentMissing"]
      })
    )
  })

  it("L4-1 a future superseder cannot hide historical valid-time overlap", () => {
    const first = ClaimLogEntry.make(Struct.assign(entry({ hex: "1", at: 10, subject: 1 }), { valid: intervals }))
    const overlap = ClaimLogEntry.make(Struct.assign(entry({ hex: "2", at: 20, subject: 1 }), { valid: intervals }))
    const future = ClaimLogEntry.make(
      Struct.assign(entry({ hex: "3", at: 30, subject: 1 }), { supersedes: O.some(first.claim) })
    )
    assertTrue(holds({ violations: checkClaimLog([first, overlap, future]), key: "ValidTimeOverlap" }))
    expect(checkClaimLog([first, ClaimLogEntry.make(Struct.assign(overlap, { scope: "other" }))])).toEqual([])
    expect(
      checkClaimLog([
        first,
        ClaimLogEntry.make(
          Struct.assign(overlap, {
            valid: ValidTime.cases.Interval.make({ validFrom: at(-10), validTo: O.some(at(0)) })
          })
        )
      ])
    ).toEqual([])
    expect(checkClaimLog([first, entry({ hex: "2", at: 20, subject: 1 })])).toEqual([])
    expect(checkClaimLog([entry({ hex: "1", at: 10, subject: 1 }), overlap])).toEqual([])
  })

  it("L4-1 explicit supersession determines half-open bounds, including equal starts", () => {
    const first = entry({ hex: "1", at: 10, subject: 1 })
    const unrelated = entry({ hex: "2", at: 20, subject: 2 })
    const successor = ClaimLogEntry.make(
      Struct.assign(entry({ hex: "3", at: 30, subject: 1 }), { supersedes: O.some(first.claim) })
    )
    const log = [first, unrelated, successor]
    assertNone(knowledgeInterval([], first.claim))
    assertSome(
      O.flatMap(knowledgeInterval(first.claim)(log), (interval) => interval.end),
      at(30)
    )
    expect(A.map(claimsAt(log, at(10)), (r) => r.claim)).toEqual([first.claim])
    expect(A.map(claimsAt(at(30))(log), (r) => r.claim)).toEqual([unrelated.claim, successor.claim])
    const equal = ClaimLogEntry.make(
      Struct.assign(entry({ hex: "4", at: 10, subject: 1 }), { supersedes: O.some(first.claim) })
    )
    expect(A.map(claimsAt([first, equal], at(10)), (r) => r.claim)).toEqual([equal.claim])
    expect(violationsOf(appendProjection(equal)([first]))).toEqual([])
  })

  it.effect.prop(
    "L4-1 minted append prefixes are ordered and stable after knowledge time strictly passes t",
    [S.Int.check(S.isBetween({ minimum: 2, maximum: 15 }))],
    Effect.fnUntraced(function* ([size]): Effect.fn.Return<void, Failure, Digest.Digest> {
      const appendAt = Effect.fnUntraced(function* (step: {
        readonly log: ReadonlyArray<ClaimLogEntry>
        readonly index: number
      }): Effect.fn.Return<ReadonlyArray<ClaimLogEntry>, Failure, Digest.Digest> {
        const { log, index } = step
        const core = coreAt({ at: index * 10, subject: index })
        const claim = yield* arrows.mint(core)
        const result = yield* arrows.appendClaim({
          log,
          record: Claims.ClaimRecord.make({ claim, core }),
          generation: { activity, at: at(0) }
        })
        assertTrue(AppendResult.guards.Appended(result))
        expect(checkClaimLog(result.log)).toEqual([])
        return result.log
      })
      const log = yield* Effect.reduce(
        A.range(1, size),
        (): ReadonlyArray<ClaimLogEntry> => [],
        (prefix, index) => appendAt({ log: prefix, index })
      )
      const before = claimsAt(log, at(15))
      const core = coreAt({ at: size * 10 + 10, subject: size + 1 })
      const claim = yield* arrows.mint(core)
      const appended = yield* arrows.appendClaim({
        log,
        record: Claims.ClaimRecord.make({ claim, core }),
        generation: { activity, at: at(0) }
      })
      assertTrue(AppendResult.guards.Appended(appended))
      expect(claimsAt(appended.log, at(15))).toEqual(before)
    })
  )
})
