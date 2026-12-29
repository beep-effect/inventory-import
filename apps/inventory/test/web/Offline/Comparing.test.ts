/**
 * A round of questions ends in time, joins only parts of one copy, and keeps what was known when nobody answers.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as TestClock from "effect/testing/TestClock"

import { Coverage, CoverageMarker } from "@inventory/catalog-contract/Comparison/values/Coverage.value"
import { Enrollment, Reply, comparedAtOnce } from "@inventory/catalog-local/Draft"

import { comparisonPace } from "../../../src/web/Offline/Comparing.data.ts"
import { compareRound } from "../../../src/web/Offline/Comparing.rules.ts"
import { OfflineRefusal } from "../../../src/web/Offline/values/OfflineRefusal.value.ts"

const uuid = SecureRandom.uuidV4Unsafe
const verifiedAt = DateTime.makeUnsafe("2026-12-29T14:05:00Z")
const envelope = {
  enrollment: Enrollment.make({ scope: Str.repeat("a", 64), grant: uuid() }),
  owner: uuid(),
  tab: uuid(),
  id: uuid()
}
const reply = (coverage: Coverage) => Reply.cases.Compared.make({ ...envelope, coverage, items: [] })
const markerAt = (position: number) =>
  S.decodeEffect(CoverageMarker)({
    generation: "0199f0a0-0000-4000-8000-000000000001",
    cut: {
      organizationId: "org_prairie",
      source: "0123456789abcdef0123456789abcdef",
      position,
      count: 0,
      digest: "v1:" + Str.repeat("0", 64)
    }
  })
const verified = (position: number) =>
  markerAt(position).pipe(Effect.map((marker) => Coverage.cases.Verified.make({ marker, verifiedAt })))
const keys = A.makeBy(comparedAtOnce + 1, (index) => `KEY-${index}`)

it.effect(
  "asks for a long file in parts and keeps every key it asked for",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const coverage = yield* verified(2)
    const sizes = yield* Ref.make<ReadonlyArray<number>>([])
    const ask = (skus: ReadonlyArray<string>) =>
      Ref.update(sizes, A.append(skus.length)).pipe(Effect.as(reply(coverage)))
    const answer = yield* compareRound({ keys, last: O.none(), ask })
    const asked = yield* Ref.get(sizes)
    expect(asked).toEqual([comparedAtOnce, 1])
    expect(O.map(answer, (known) => [known.coverage.kind, HashSet.size(known.asked)])).toEqual(
      O.some(["Verified", comparedAtOnce + 1])
    )
  })
)

it.effect(
  "drops a round when the copy changed between two parts",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const before = yield* verified(2)
    const after = yield* verified(3)
    const answer = yield* compareRound({
      keys,
      last: O.none(),
      ask: (skus) => Effect.succeed(reply(skus.length === 1 ? after : before))
    })
    expect(answer).toEqual(O.none())
  })
)

it.effect(
  "stops waiting for a worker that never replies, and no longer calls its last answer verified",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const coverage = yield* verified(2)
    const last = O.some({ coverage, items: [], asked: HashSet.make("SHH-9574") })
    const silent = { keys: ["SHH-9574"], ask: () => Effect.never }
    const first = yield* compareRound({ ...silent, last: O.none() }).pipe(Effect.forkChild)
    const later = yield* compareRound({ ...silent, last }).pipe(Effect.forkChild)
    yield* TestClock.adjust(comparisonPace)
    const nothing = yield* Fiber.join(first)
    const known = yield* Fiber.join(later)
    expect(nothing).toEqual(O.none())
    expect(O.map(known, (kept) => kept.coverage)).toEqual(
      O.some(Coverage.cases.Behind.make({ marker: coverage.marker, verifiedAt }))
    )
    expect(O.exists(known, (kept) => HashSet.has(kept.asked, "SHH-9574"))).toBe(true)
  })
)

it.effect(
  "takes a refusal for no answer",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const ask = () => Effect.fail(OfflineRefusal.make({ reason: "Busy" }))
    const answer = yield* compareRound({ keys: [], last: O.none(), ask })
    expect(answer).toEqual(O.none())
  })
)
