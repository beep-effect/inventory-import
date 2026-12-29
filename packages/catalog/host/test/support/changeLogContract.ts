/**
 * What every change log must do, whichever store it is on. The bench stores items the way that store's writes do.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import type * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import type * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import type * as Digest from "effect/crypto/Digest"

import { comparisonDigest } from "@inventory/catalog-contract/Comparison/ComparisonDigest.rules"
import { ComparisonChange } from "@inventory/catalog-contract/Comparison/values/ComparisonChange.value"
import { ComparisonSourceId } from "@inventory/catalog-contract/Comparison/values/ComparisonSourceId.id"
import { LogPosition } from "@inventory/catalog-contract/Comparison/values/LogPosition.value"
import { ScopeHead } from "@inventory/catalog-contract/Comparison/values/SourceCut.value"
import { InventoryMemory } from "@inventory/catalog-domain/Comparison/ChangeLog.memory"
import { ChangeLog } from "@inventory/catalog-domain/Comparison/ChangeLog.port"
import type { UnreadableItem } from "@inventory/catalog-domain/Comparison/UnreadableItem.rejection"
import { LogEntry } from "@inventory/catalog-domain/Comparison/values/LogPage.value"
import type { OrganizationId } from "@inventory/kernel/Ids"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { itemOf, northline, opened, prairie, put } from "./comparisonBench.ts"

type Services = ChangeLog | InventoryMemory
type Failure = S.SchemaError | StorageUnavailable | UnreadableItem | Cause.NoSuchElementError

const start = LogPosition.make(0)

/** What an entry says, without the position the store chose. */
const told = LogEntry.match({
  Readable: ({ change }) =>
    ComparisonChange.match(change, {
      Upsert: ({ fields }) => `stored ${fields.sku}`,
      Delete: ({ sku }) => `removed ${sku}`
    }),
  Unreadable: () => "unreadable"
})

const positionOf = LogEntry.match({
  Readable: ({ change }) => change.position,
  Unreadable: ({ position }) => position
})

const previousOf = LogEntry.match({
  Readable: ({ change }) => O.some(change.previousPosition),
  Unreadable: () => O.none<LogPosition>()
})

const entriesAfter = Effect.fnUntraced(function* (input: {
  readonly organizationId: OrganizationId
  readonly after: LogPosition
}): Effect.fn.Return<ReadonlyArray<LogEntry>, StorageUnavailable, ChangeLog> {
  const log = yield* ChangeLog
  const page = yield* log.read({ ...input, take: 100 })
  return A.flatMap(O.toArray(page), Struct.get("entries"))
})

/** Declares the tests of a change log over the layer given. Each test gets a fresh one. */
export const changeLogContract = (subject: {
  readonly name: string
  readonly layer: Layer.Layer<Services | Digest.Digest, StorageUnavailable>
}): void => {
  it.layer(subject.layer, { buildPerTest: true })(`the change log: ${subject.name}`, (test) => {
    test.effect(
      "gives one organization's changes in order, each naming the one before it",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Services> {
        const inventory = yield* InventoryMemory
        yield* put({ organizationId: prairie, sku: "BLT-0042", unitCost: "1" })
        yield* put({ organizationId: northline, sku: "BLT-0042", unitCost: "9" })
        yield* put({ organizationId: prairie, sku: "BLT-0042", unitCost: "1.005" })
        yield* inventory.remove({ organizationId: prairie, sku: "BLT-0042" })
        const entries = yield* entriesAfter({ organizationId: prairie, after: start })
        const positions = A.map(entries, positionOf)
        expect(A.map(entries, told)).toEqual(["stored BLT-0042", "stored BLT-0042", "removed BLT-0042"])
        expect(A.getSomes(A.map(entries, previousOf))).toEqual([start, ...A.dropRight(positions, 1)])
      })
    )

    test.effect(
      "gives a page after the position asked for, with where the log stands",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Services> {
        const log = yield* ChangeLog
        yield* put({ organizationId: prairie, sku: "AAA-0001", unitCost: "1" })
        yield* put({ organizationId: prairie, sku: "AAA-0002", unitCost: "1" })
        yield* put({ organizationId: prairie, sku: "AAA-0003", unitCost: "1" })
        const end = yield* opened(prairie)
        const all = yield* entriesAfter({ organizationId: prairie, after: start })
        const pages = yield* Effect.forEach(
          A.take(A.map(all, positionOf), 1),
          (after) => log.read({ organizationId: prairie, after, take: 1 }),
          { concurrency: 1 }
        )
        const read = A.map(A.getSomes(pages), ({ head, entries }) => ({ head, entries: A.map(entries, told) }))
        expect(read).toEqual([{ head: end, entries: ["stored AAA-0002"] }])
      })
    )

    test.effect(
      "answers an entry it cannot decode in its place",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Services> {
        const inventory = yield* InventoryMemory
        yield* put({ organizationId: prairie, sku: "AAA-0001", unitCost: "1" })
        yield* inventory.spoil(prairie)
        yield* put({ organizationId: prairie, sku: "AAA-0002", unitCost: "1" })
        const entries = yield* entriesAfter({ organizationId: prairie, after: start })
        const positions = A.map(entries, positionOf)
        expect(A.map(entries, told)).toEqual(["stored AAA-0001", "unreadable", "stored AAA-0002"])
        expect(positions).toEqual(A.sort(positions, Order.Number))
      })
    )

    test.effect(
      "opens a log at position 0 for an organization that never stored an item, and only once",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Services> {
        const log = yield* ChangeLog
        const before = yield* log.head(prairie)
        const first = yield* opened(prairie)
        const again = yield* opened(prairie)
        const cut = yield* log.cut(prairie)
        expect(before).toEqual(O.none())
        expect(first.position).toBe(start)
        expect(again).toEqual(first)
        expect(O.map(cut, Struct.get("count"))).toEqual(O.some(0))
      })
    )

    test.effect(
      "prunes only what was acknowledged, and never gives a position twice",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Services> {
        const log = yield* ChangeLog
        yield* put({ organizationId: prairie, sku: "AAA-0001", unitCost: "1" })
        const reached = yield* opened(prairie)
        yield* put({ organizationId: prairie, sku: "AAA-0002", unitCost: "1" })
        const early = yield* log.prune({ organizationId: prairie, take: 10 })
        yield* log.acknowledge(reached)
        const pruned = yield* log.prune({ organizationId: prairie, take: 10 })
        const left = yield* entriesAfter({ organizationId: prairie, after: start })
        const end = yield* opened(prairie)
        yield* log.acknowledge(end)
        yield* log.prune({ organizationId: prairie, take: 10 })
        yield* put({ organizationId: prairie, sku: "AAA-0003", unitCost: "1" })
        const later = yield* opened(prairie)
        expect([early, pruned]).toEqual([0, 1])
        expect(A.map(left, told)).toEqual(["stored AAA-0002"])
        expect(later.position).toBeGreaterThan(end.position)
      })
    )

    test.effect(
      "prunes no more than it is asked to",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Services> {
        const log = yield* ChangeLog
        yield* put({ organizationId: prairie, sku: "AAA-0001", unitCost: "1" })
        yield* put({ organizationId: prairie, sku: "AAA-0002", unitCost: "1" })
        const end = yield* opened(prairie)
        yield* log.acknowledge(end)
        const pruned = yield* log.prune({ organizationId: prairie, take: 1 })
        const left = yield* entriesAfter({ organizationId: prairie, after: start })
        expect(pruned).toBe(1)
        expect(A.map(left, told)).toEqual(["stored AAA-0002"])
      })
    )

    test.effect(
      "keeps its acknowledgment through one that is older, of another log or past the end",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Services> {
        const log = yield* ChangeLog
        yield* put({ organizationId: prairie, sku: "AAA-0001", unitCost: "1" })
        const first = yield* opened(prairie)
        yield* put({ organizationId: prairie, sku: "AAA-0002", unitCost: "1" })
        const second = yield* opened(prairie)
        const elsewhere = ComparisonSourceId.make(Str.repeat("0", 32))
        const past = LogPosition.make(second.position + 1)
        yield* log.acknowledge(ScopeHead.make(Struct.assign(second, { source: elsewhere })))
        yield* log.acknowledge(ScopeHead.make(Struct.assign(second, { position: past })))
        const refused = yield* log.prune({ organizationId: prairie, take: 10 })
        yield* log.acknowledge(second)
        yield* log.acknowledge(first)
        const pruned = yield* log.prune({ organizationId: prairie, take: 10 })
        expect([refused, pruned]).toEqual([0, 2])
      })
    )

    test.effect(
      "scans stored items page by page in the order of their SKUs",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Services> {
        const log = yield* ChangeLog
        yield* Effect.forEach(
          ["CCC-0003", "AAA-0001", "EEE-0005", "BBB-0002", "DDD-0004"],
          (sku) => put({ organizationId: prairie, sku, unitCost: "1" }),
          { concurrency: 1 }
        )
        yield* put({ organizationId: northline, sku: "AAA-0000", unitCost: "1" })
        const first = yield* log.scan({ organizationId: prairie, after: O.none(), take: 3 })
        const after = O.map(A.last(first), Struct.get("sku"))
        const rest = yield* log.scan({ organizationId: prairie, after, take: 3 })
        expect(A.map(first, Struct.get("sku"))).toEqual(["AAA-0001", "BBB-0002", "CCC-0003"])
        expect(A.map(rest, Struct.get("sku"))).toEqual(["DDD-0004", "EEE-0005"])
      })
    )

    test.effect(
      "cuts the count and digest of what one organization stores at the log's position",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Services | Digest.Digest> {
        const log = yield* ChangeLog
        yield* put({ organizationId: prairie, sku: "AAA-0001", unitCost: "12.33" })
        yield* put({ organizationId: prairie, sku: "AAA-0001", unitCost: "13.45" })
        yield* put({ organizationId: northline, sku: "AAA-0001", unitCost: "1" })
        const head = yield* log.head(prairie)
        const cut = yield* log.cut(prairie)
        const item = yield* itemOf({ sku: "AAA-0001", unitCost: "13.45" })
        const digest = yield* comparisonDigest({ organizationId: prairie, items: [item] })
        expect(cut).toEqual(O.map(head, (at) => Struct.assign(at, { count: 1, digest })))
      })
    )

    test.effect(
      "lists the organizations that have a log, and forgets one that left",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Services> {
        const log = yield* ChangeLog
        const inventory = yield* InventoryMemory
        yield* put({ organizationId: prairie, sku: "AAA-0001", unitCost: "1" })
        yield* put({ organizationId: northline, sku: "AAA-0001", unitCost: "1" })
        const first = yield* log.organizations({ after: O.none(), take: 1 })
        const rest = yield* log.organizations({ after: A.last(first), take: 5 })
        yield* inventory.depart(prairie)
        const left = yield* log.organizations({ after: O.none(), take: 5 })
        const cut = yield* log.cut(prairie)
        const page = yield* log.read({ organizationId: prairie, after: start, take: 5 })
        expect([first, rest, left]).toEqual([[northline], [prairie], [northline]])
        expect([cut, page]).toEqual([O.none(), O.none()])
      })
    )

    test.effect(
      "opens no log for an organization that left",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Services> {
        const log = yield* ChangeLog
        const inventory = yield* InventoryMemory
        yield* put({ organizationId: prairie, sku: "AAA-0001", unitCost: "1" })
        yield* inventory.depart(prairie)
        const refused = yield* log.open(prairie)
        const head = yield* log.head(prairie)
        const other = yield* log.open(northline)
        expect([refused, head]).toEqual([O.none(), O.none()])
        expect(O.map(other, ({ position }) => position)).toEqual(O.some(0))
      })
    )

    test.effect(
      "names a new source when the database was replaced",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Services> {
        const inventory = yield* InventoryMemory
        const before = yield* opened(prairie)
        yield* inventory.startAgain
        const after = yield* opened(prairie)
        expect(after.source).not.toBe(before.source)
      })
    )
  })
}
