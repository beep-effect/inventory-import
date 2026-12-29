/**
 * What every copy of the inventory must do, whichever store it is on.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as BigDecimal from "effect/BigDecimal"
import * as Effect from "effect/Effect"
import type * as Layer from "effect/Layer"
import * as O from "effect/Option"
import type * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import type * as Digest from "effect/crypto/Digest"

import { comparisonDigest } from "@inventory/catalog-contract/Comparison/ComparisonDigest.rules"
import { ComparisonChange } from "@inventory/catalog-contract/Comparison/values/ComparisonChange.value"
import { ComparisonGenerationId } from "@inventory/catalog-contract/Comparison/values/ComparisonGenerationId.id"
import { ComparisonSourceId } from "@inventory/catalog-contract/Comparison/values/ComparisonSourceId.id"
import { CoverageMarker } from "@inventory/catalog-contract/Comparison/values/Coverage.value"
import { LogPosition } from "@inventory/catalog-contract/Comparison/values/LogPosition.value"
import { ScopeHead, SourceCut } from "@inventory/catalog-contract/Comparison/values/SourceCut.value"
import type { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import { CopyRows } from "@inventory/catalog-domain/Comparison/ComparisonCopy.memory"
import { ComparisonCopy } from "@inventory/catalog-domain/Comparison/ComparisonCopy.port"
import type { UnreadableItem } from "@inventory/catalog-domain/Comparison/UnreadableItem.rejection"
import { ComparisonScope } from "@inventory/catalog-domain/Comparison/values/ComparisonScope.value"
import type { OrganizationId } from "@inventory/kernel/Ids"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { awkwardItemOf, itemOf, northline, prairie } from "./comparisonBench.ts"

type Services = ComparisonCopy | CopyRows | Digest.Digest
type Failure = S.SchemaError | StorageUnavailable | UnreadableItem

const first = ComparisonGenerationId.make("10000000-0000-4000-8000-000000000001")
const second = ComparisonGenerationId.make("10000000-0000-4000-8000-000000000002")
const abandoned = ComparisonGenerationId.make("10000000-0000-4000-8000-000000000003")
const source = ComparisonSourceId.make(Str.repeat("a", 32))

const headAt = (input: { readonly organizationId: OrganizationId; readonly position: number }): ScopeHead =>
  ScopeHead.make({ organizationId: input.organizationId, source, position: LogPosition.make(input.position) })

/** A full build at position 4 that holds AAA-0001 at 12.33. */
const fullBuild = Effect.fnUntraced(function* (build: {
  readonly organizationId: OrganizationId
  readonly generation: ComparisonGenerationId
}): Effect.fn.Return<void, Failure, ComparisonCopy> {
  const copies = yield* ComparisonCopy
  const item = yield* itemOf({ sku: "AAA-0001", unitCost: "12.33" })
  yield* copies.begin({ generation: build.generation, head: headAt({ ...build, position: 4 }) })
  yield* copies.fill({ ...build, items: [item], last: true })
})

/** Full builds of both organizations, and what the one answers now. */
const bothFull = Effect.fnUntraced(function* (
  watched: OrganizationId
): Effect.fn.Return<O.Option<CoverageMarker>, Failure, ComparisonCopy> {
  const copies = yield* ComparisonCopy
  yield* fullBuild({ organizationId: prairie, generation: first })
  yield* fullBuild({ organizationId: northline, generation: second })
  return yield* copies.contents(watched)
})

const upsert = Effect.fnUntraced(function* (input: {
  readonly organizationId: OrganizationId
  readonly sku: string
  readonly unitCost: string
  readonly from: number
  readonly to: number
}): Effect.fn.Return<ComparisonChange, S.SchemaError> {
  const fields = yield* itemOf(input)
  return ComparisonChange.cases.Upsert.make({
    organizationId: input.organizationId,
    position: LogPosition.make(input.to),
    previousPosition: LogPosition.make(input.from),
    fields
  })
})

const removal = (input: { readonly sku: string; readonly from: number; readonly to: number }): ComparisonChange =>
  ComparisonChange.cases.Delete.make({
    organizationId: prairie,
    position: LogPosition.make(input.to),
    previousPosition: LogPosition.make(input.from),
    sku: input.sku
  })

/** The marker of a copy that holds exactly these items at the position. */
const markerOf = Effect.fnUntraced(function* (input: {
  readonly organizationId: OrganizationId
  readonly generation: ComparisonGenerationId
  readonly position: number
  readonly items: ReadonlyArray<{ readonly sku: string; readonly unitCost: string }>
}): Effect.fn.Return<CoverageMarker, S.SchemaError, Digest.Digest> {
  const { organizationId, generation } = input
  const items = yield* Effect.forEach(input.items, itemOf, { concurrency: 1 })
  const digest = yield* comparisonDigest({ organizationId, items })
  const cut = SourceCut.make(Struct.assign(headAt(input), { count: items.length, digest }))
  return CoverageMarker.make({ generation, cut })
})

const stored = [{ sku: "AAA-0001", unitCost: "12.33" }]

/** The SKUs and costs held for the organization's first build and for its second. */
const heldRows = Effect.fnUntraced(function* (
  organizationId: OrganizationId
): Effect.fn.Return<ReadonlyArray<ReadonlyArray<string>>, never, CopyRows> {
  const rows = yield* CopyRows
  const builds = yield* Effect.forEach(
    [first, second],
    (generation) => rows.of(ComparisonScope.make({ organizationId, generation })),
    {
      concurrency: 1
    }
  )
  return A.map(
    builds,
    A.map(({ sku, unitCost }: ItemFields) => `${sku} ${BigDecimal.format(unitCost)}`)
  )
})

/** The first full build of an organization, and the marker that fits it. */
const publishableBuild = Effect.gen(function* () {
  yield* fullBuild({ organizationId: prairie, generation: first })
  return yield* markerOf({ organizationId: prairie, generation: first, position: 4, items: stored })
})

/** Declares the tests of a copy over the layer given. Each test gets a fresh one. */
export const comparisonCopyContract = (subject: {
  readonly name: string
  readonly layer: Layer.Layer<Services, StorageUnavailable>
}): void => {
  it.layer(subject.layer, { buildPerTest: true })(`the copy of the inventory: ${subject.name}`, (test) => {
    test.effect(
      "makes a change and moves to its position",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Services> {
        const copies = yield* ComparisonCopy
        yield* fullBuild({ organizationId: prairie, generation: first })
        const change = yield* upsert({ organizationId: prairie, sku: "AAA-0001", unitCost: "13.45", from: 4, to: 7 })
        const outcome = yield* copies.apply({ generation: first, change })
        const held = yield* copies.contents(prairie)
        const expected = yield* markerOf({
          organizationId: prairie,
          generation: first,
          position: 7,
          items: [{ sku: "AAA-0001", unitCost: "13.45" }]
        })
        expect(outcome).toBe("Applied")
        expect(held).toEqual(O.some(expected))
      })
    )

    test.effect(
      "changes nothing for a change it holds already",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Services> {
        const copies = yield* ComparisonCopy
        yield* fullBuild({ organizationId: prairie, generation: first })
        const older = yield* upsert({ organizationId: prairie, sku: "AAA-0001", unitCost: "13.45", from: 4, to: 7 })
        const newer = yield* upsert({ organizationId: prairie, sku: "AAA-0001", unitCost: "14", from: 7, to: 9 })
        yield* copies.apply({ generation: first, change: older })
        yield* copies.apply({ generation: first, change: newer })
        const before = yield* copies.contents(prairie)
        const again = yield* copies.apply({ generation: first, change: older })
        const last = yield* copies.apply({ generation: first, change: newer })
        const after = yield* copies.contents(prairie)
        expect([again, last]).toEqual(["AlreadyHeld", "AlreadyHeld"])
        expect(after).toEqual(before)
      })
    )

    test.effect(
      "refuses a change whose previous one it does not hold, for that organization alone",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Services> {
        const copies = yield* ComparisonCopy
        const before = yield* bothFull(prairie)
        const gap = yield* upsert({ organizationId: prairie, sku: "AAA-0002", unitCost: "1", from: 6, to: 7 })
        const next = yield* upsert({ organizationId: northline, sku: "AAA-0002", unitCost: "1", from: 4, to: 8 })
        const refused = yield* copies.apply({ generation: first, change: gap })
        const made = yield* copies.apply({ generation: second, change: next })
        const after = yield* copies.contents(prairie)
        expect([refused, made]).toEqual(["Gap", "Applied"])
        expect(after).toEqual(before)
      })
    )

    test.effect(
      "moves on when the item to remove is not there",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Services> {
        const copies = yield* ComparisonCopy
        yield* fullBuild({ organizationId: prairie, generation: first })
        const absent = yield* copies.apply({ generation: first, change: removal({ sku: "ZZZ-9999", from: 4, to: 5 }) })
        const present = yield* copies.apply({ generation: first, change: removal({ sku: "AAA-0001", from: 5, to: 6 }) })
        const held = yield* copies.contents(prairie)
        const expected = yield* markerOf({ organizationId: prairie, generation: first, position: 6, items: [] })
        expect([absent, present]).toEqual(["Applied", "Applied"])
        expect(held).toEqual(O.some(expected))
      })
    )

    test.effect(
      "keeps all four decimals of a cost",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Services> {
        const copies = yield* ComparisonCopy
        yield* fullBuild({ organizationId: prairie, generation: first })
        const change = yield* upsert({ organizationId: prairie, sku: "AAA-0001", unitCost: "1.0051", from: 4, to: 5 })
        yield* copies.apply({ generation: first, change })
        const held = yield* copies.contents(prairie)
        const expected = yield* markerOf({
          organizationId: prairie,
          generation: first,
          position: 5,
          items: [{ sku: "AAA-0001", unitCost: "1.0051" }]
        })
        expect(held).toEqual(O.some(expected))
      })
    )

    test.effect(
      "takes no change and shows no contents while it is being filled",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Services> {
        const copies = yield* ComparisonCopy
        const item = yield* itemOf({ sku: "AAA-0001", unitCost: "12.33" })
        const change = yield* upsert({ organizationId: prairie, sku: "AAA-0001", unitCost: "13", from: 4, to: 5 })
        yield* copies.begin({ generation: first, head: headAt({ organizationId: prairie, position: 4 }) })
        yield* copies.fill({ organizationId: prairie, generation: first, items: [item], last: false })
        const outcome = yield* copies.apply({ generation: first, change })
        const held = yield* copies.contents(prairie)
        const marker = yield* markerOf({
          organizationId: prairie,
          generation: first,
          position: 4,
          items: stored
        })
        const published = yield* copies.publish(marker)
        expect([outcome, held, published]).toEqual(["Superseded", O.none(), false])
      })
    )

    test.effect(
      "keeps the published build beside a new one until that is published",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Services> {
        const copies = yield* ComparisonCopy
        const old = yield* publishableBuild
        const fresh = yield* markerOf({ organizationId: prairie, generation: second, position: 4, items: stored })
        const before = yield* copies.published(prairie)
        yield* copies.publish(old)
        yield* fullBuild({ organizationId: prairie, generation: second })
        const during = yield* copies.published(prairie)
        const late = yield* copies.publish(old)
        const done = yield* copies.publish(fresh)
        const after = yield* copies.published(prairie)
        expect([before, during, after]).toEqual([O.none(), O.some(old), O.some(fresh)])
        expect([late, done]).toEqual([false, true])
      })
    )

    test.effect(
      "keeps the published items readable while a new build is filled, and removes them when that is published",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Services> {
        const copies = yield* ComparisonCopy
        const old = yield* publishableBuild
        yield* copies.publish(old)
        const item = yield* itemOf({ sku: "BBB-0002", unitCost: "1" })
        const page = { organizationId: prairie, generation: second, items: [item] }
        const change = yield* upsert({ organizationId: prairie, sku: "CCC-0003", unitCost: "2", from: 4, to: 5 })
        yield* copies.begin({ generation: abandoned, head: headAt({ organizationId: prairie, position: 4 }) })
        yield* copies.begin({ generation: second, head: headAt({ organizationId: prairie, position: 4 }) })
        const begun = yield* heldRows(prairie)
        yield* copies.fill({ ...page, last: true })
        yield* copies.apply({ generation: second, change })
        const beside = yield* heldRows(prairie)
        const fresh = yield* copies.contents(prairie)
        yield* Effect.forEach(O.toArray(fresh), copies.publish, { concurrency: 1 })
        const after = yield* heldRows(prairie)
        expect(begun).toEqual([["AAA-0001 12.33"], []])
        expect(beside).toEqual([["AAA-0001 12.33"], ["BBB-0002 1", "CCC-0003 2"]])
        expect(after).toEqual([[], ["BBB-0002 1", "CCC-0003 2"]])
      })
    )

    test.effect(
      "removes the items of an unfinished build when another replaces it",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Services> {
        const copies = yield* ComparisonCopy
        yield* fullBuild({ organizationId: prairie, generation: first })
        yield* copies.begin({ generation: second, head: headAt({ organizationId: prairie, position: 4 }) })
        const held = yield* heldRows(prairie)
        expect(held).toEqual([[], []])
      })
    )

    test.effect(
      "gives back a NUL and an unpaired surrogate as they were stored",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Services> {
        const copies = yield* ComparisonCopy
        const rows = yield* CopyRows
        const filled = yield* awkwardItemOf({ sku: "AAA-0001", unitCost: "1" })
        const changed = yield* awkwardItemOf({ sku: "AAA-0002", unitCost: "2" })
        const change = ComparisonChange.cases.Upsert.make({
          organizationId: prairie,
          position: LogPosition.make(5),
          previousPosition: LogPosition.make(4),
          fields: changed
        })
        yield* copies.begin({ generation: first, head: headAt({ organizationId: prairie, position: 4 }) })
        yield* copies.fill({ organizationId: prairie, generation: first, items: [filled], last: true })
        yield* copies.apply({ generation: first, change })
        const held = yield* rows.of(ComparisonScope.make({ organizationId: prairie, generation: first }))
        const contents = yield* copies.contents(prairie)
        const digest = yield* comparisonDigest({ organizationId: prairie, items: [filled, changed] })
        expect(held).toEqual([filled, changed])
        expect(O.map(contents, ({ cut }) => cut.digest)).toEqual(O.some(digest))
      })
    )

    test.effect(
      "takes neither items nor changes for a build that was replaced",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Services> {
        const copies = yield* ComparisonCopy
        const item = yield* itemOf({ sku: "ZZZ-9999", unitCost: "1" })
        const change = yield* upsert({ organizationId: prairie, sku: "ZZZ-9999", unitCost: "1", from: 4, to: 5 })
        yield* copies.begin({ generation: first, head: headAt({ organizationId: prairie, position: 4 }) })
        yield* fullBuild({ organizationId: prairie, generation: second })
        const before = yield* copies.contents(prairie)
        const filled = yield* copies.fill({ organizationId: prairie, generation: first, items: [item], last: true })
        const applied = yield* copies.apply({ generation: first, change })
        const after = yield* copies.contents(prairie)
        expect([filled, applied]).toEqual([false, "Superseded"])
        expect(after).toEqual(before)
      })
    )

    test.effect(
      "keeps the items of a replaced build out of the one being filled",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Services> {
        const copies = yield* ComparisonCopy
        const item = yield* itemOf({ sku: "ZZZ-9999", unitCost: "1" })
        const head = headAt({ organizationId: prairie, position: 4 })
        yield* copies.begin({ generation: first, head })
        yield* copies.begin({ generation: second, head })
        const late = yield* copies.fill({ organizationId: prairie, generation: first, items: [item], last: false })
        yield* copies.fill({ organizationId: prairie, generation: second, items: [], last: true })
        const held = yield* copies.contents(prairie)
        const expected = yield* markerOf({ organizationId: prairie, generation: second, position: 4, items: [] })
        expect(late).toBe(false)
        expect(held).toEqual(O.some(expected))
      })
    )

    test.effect(
      "publishes no marker of a place it has left",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Services> {
        const copies = yield* ComparisonCopy
        yield* fullBuild({ organizationId: prairie, generation: first })
        const checked = yield* copies.contents(prairie).pipe(Effect.map(O.toArray))
        yield* copies.apply({ generation: first, change: removal({ sku: "AAA-0001", from: 4, to: 5 }) })
        const answers = yield* Effect.forEach(checked, copies.publish, { concurrency: 1 })
        const published = yield* copies.published(prairie)
        expect(answers).toEqual([false])
        expect(published).toEqual(O.none())
      })
    )

    test.effect(
      "goes on taking changes once it is published, and is published again further on",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Services> {
        const copies = yield* ComparisonCopy
        const old = yield* publishableBuild
        yield* copies.publish(old)
        const outcome = yield* copies.apply({
          generation: first,
          change: removal({ sku: "AAA-0001", from: 4, to: 5 })
        })
        const later = yield* markerOf({ organizationId: prairie, generation: first, position: 5, items: [] })
        const renewed = yield* copies.publish(later)
        const progress = yield* copies.progress(prairie)
        const published = yield* copies.published(prairie)
        expect([outcome, renewed]).toEqual(["Applied", true])
        expect(O.map(progress, Struct.pick(["position", "standing"]))).toEqual(
          O.some({ position: 5, standing: "Published" })
        )
        expect(published).toEqual(O.some(later))
      })
    )

    test.effect(
      "drops one organization and leaves the other",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Services> {
        const copies = yield* ComparisonCopy
        const old = yield* publishableBuild
        yield* copies.publish(old)
        yield* fullBuild({ organizationId: prairie, generation: second })
        yield* fullBuild({ organizationId: northline, generation: first })
        const before = yield* copies.contents(northline)
        yield* copies.drop(prairie)
        yield* copies.drop(prairie)
        const left = yield* copies.organizations({ after: O.none(), take: 5 })
        const progress = yield* copies.progress(prairie)
        const published = yield* copies.published(prairie)
        const rows = yield* Effect.forEach([prairie, northline], heldRows, { concurrency: 1 })
        const after = yield* copies.contents(northline)
        expect(rows).toEqual([
          [[], []],
          [["AAA-0001 12.33"], []]
        ])
        expect(published).toEqual(O.none())
        expect(left).toEqual([northline])
        expect(progress).toEqual(O.none())
        expect(after).toEqual(before)
      })
    )
  })
}
