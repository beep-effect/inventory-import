/**
 * What the relay must do over any change log and any copy: the copy ends equal to the inventory, or says it does not.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import type * as Layer from "effect/Layer"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import type * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import { ComparisonGenerationId } from "@inventory/catalog-contract/Comparison/values/ComparisonGenerationId.id"
import { LogPosition } from "@inventory/catalog-contract/Comparison/values/LogPosition.value"
import { ScopeHead } from "@inventory/catalog-contract/Comparison/values/SourceCut.value"
import { InventoryMemory } from "@inventory/catalog-domain/Comparison/ChangeLog.memory"
import { ChangeLog } from "@inventory/catalog-domain/Comparison/ChangeLog.port"
import { ComparisonCopy } from "@inventory/catalog-domain/Comparison/ComparisonCopy.port"
import { Reconciliation } from "@inventory/catalog-domain/Comparison/Reconciliation.port"
import { backfill, relayAll } from "@inventory/catalog-domain/Comparison/Relay.rules"
import { ShapeScope } from "@inventory/catalog-domain/Comparison/ShapeScope.port"
import type { UnreadableItem } from "@inventory/catalog-domain/Comparison/UnreadableItem.rejection"
import { Reconciled } from "@inventory/catalog-domain/Comparison/values/Reconciled.value"
import { RelayOutcome } from "@inventory/catalog-domain/Comparison/values/RelayOutcome.value"
import type { OrganizationId } from "@inventory/kernel/Ids"
import { StorageUnavailable } from "@inventory/kernel/Storage"

import type { Feed } from "./comparisonBench.ts"
import { itemOf, northline, prairie, put } from "./comparisonBench.ts"
import { editor } from "./database.ts"

type Failure = S.SchemaError | StorageUnavailable | UnreadableItem

const pages = { take: 2 }

const unwritable = Effect.fail(StorageUnavailable.make({ during: "Write" }))
const unreadable = Effect.fail(StorageUnavailable.make({ during: "Read" }))

const kinds: (outcomes: ReadonlyArray<RelayOutcome>) => ReadonlyArray<RelayOutcome["kind"]> = A.map(Struct.get("kind"))

/** Whether what the copy published equals what the inventory holds now. */
const complete = Effect.fnUntraced(function* (
  organizationId: OrganizationId
): Effect.fn.Return<boolean, Failure, ChangeLog | ComparisonCopy> {
  const log = yield* ChangeLog
  const copies = yield* ComparisonCopy
  const cut = yield* log.cut(organizationId)
  const published = yield* copies.published(organizationId)
  expect(O.map(published, Struct.get("cut"))).toEqual(cut)
  return O.isSome(cut)
})

/** Both organizations stored one item under the same SKU and are published. */
const bothCurrent = Effect.gen(function* () {
  yield* put({ organizationId: prairie, sku: "AAA-0001", unitCost: "12.33" })
  yield* put({ organizationId: northline, sku: "AAA-0001", unitCost: "99" })
  yield* relayAll(pages)
})

/** Declares the tests of the relay over the layer given. Each test gets a fresh one. */
export const comparisonFeedContract = (subject: {
  readonly name: string
  readonly layer: Layer.Layer<Feed, StorageUnavailable>
}): void => {
  it.layer(subject.layer, { buildPerTest: true })(`the relay: ${subject.name}`, (test) => {
    test.effect(
      "ends equal to the inventory for two organizations that share a SKU",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Feed> {
        const inventory = yield* InventoryMemory
        yield* bothCurrent
        yield* put({ organizationId: prairie, sku: "AAA-0001", unitCost: "13.45" })
        yield* put({ organizationId: prairie, sku: "AAA-0002", unitCost: "1.0051" })
        yield* put({ organizationId: prairie, sku: "AAA-0003", unitCost: "1" })
        yield* inventory.remove({ organizationId: prairie, sku: "AAA-0002" })
        const outcomes = yield* relayAll(pages)
        const here = yield* complete(prairie)
        const there = yield* complete(northline)
        expect(kinds(outcomes)).toEqual(["Current", "Current"])
        expect([here, there]).toEqual([true, true])
      })
    )

    test.effect(
      "ends equal to the inventory when items change while they are being copied",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Feed> {
        const log = yield* ChangeLog
        const inventory = yield* InventoryMemory
        const changed = yield* itemOf({ sku: "AAA-0001", unitCost: "13.45" })
        const added = yield* itemOf({ sku: "AAA-0000", unitCost: "1" })
        yield* Effect.forEach(
          ["AAA-0001", "AAA-0002", "AAA-0003", "AAA-0004"],
          (sku) => put({ organizationId: prairie, sku, unitCost: "12.33" }),
          { concurrency: 1 }
        )
        const pagesRead = yield* Ref.make(0)
        const scan: typeof log.scan = Effect.fnUntraced(function* (asked): Effect.fn.Return<
          Effect.Success<ReturnType<typeof log.scan>>,
          StorageUnavailable | UnreadableItem
        > {
          const page = yield* log.scan(asked)
          const read = yield* Ref.updateAndGet(pagesRead, Num.increment)
          if (read === 1) {
            yield* inventory.put({ organizationId: prairie, fields: changed })
            yield* inventory.put({ organizationId: prairie, fields: added })
            yield* inventory.remove({ organizationId: prairie, sku: "AAA-0002" })
            yield* inventory.remove({ organizationId: prairie, sku: "AAA-0004" })
          }
          return page
        })
        const outcome = yield* backfill({ organizationId: prairie, take: 2 }).pipe(
          Effect.provideService(ChangeLog, ChangeLog.of({ ...log, scan }))
        )
        const held = yield* complete(prairie)
        expect(outcome.kind).toBe("Current")
        expect(held).toBe(true)
      })
    )

    test.effect(
      "makes a change once when a crash came before its acknowledgment",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Feed> {
        const log = yield* ChangeLog
        yield* bothCurrent
        yield* put({ organizationId: prairie, sku: "AAA-0002", unitCost: "1" })
        const crashed = yield* relayAll(pages).pipe(
          Effect.provideService(
            ChangeLog,
            ChangeLog.of({ ...log, acknowledge: Effect.fn("ChangeLog.acknowledge")(() => unwritable) })
          ),
          Effect.isFailure
        )
        const outcomes = yield* relayAll(pages)
        const held = yield* complete(prairie)
        const left = yield* log.read({ organizationId: prairie, after: LogPosition.make(0), take: 10 })
        expect([crashed, held]).toEqual([true, true])
        expect(kinds(outcomes)).toEqual(["Current", "Current"])
        expect(O.map(left, Struct.get("entries"))).toEqual(O.some([]))
      })
    )

    test.effect(
      "stops only the organization that lost a change, until it is built anew",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Feed> {
        const inventory = yield* InventoryMemory
        const copies = yield* ComparisonCopy
        yield* bothCurrent
        const before = yield* copies.published(prairie)
        yield* put({ organizationId: prairie, sku: "AAA-0002", unitCost: "1" })
        yield* put({ organizationId: prairie, sku: "AAA-0003", unitCost: "1" })
        yield* inventory.lose(prairie)
        yield* put({ organizationId: northline, sku: "AAA-0002", unitCost: "1" })
        const outcomes = yield* relayAll(pages)
        const kept = yield* copies.published(prairie)
        const there = yield* complete(northline)
        const repaired = yield* backfill({ organizationId: prairie, take: 2 })
        const here = yield* complete(prairie)
        expect(outcomes).toEqual([
          expect.objectContaining({ kind: "Current", organizationId: northline }),
          { kind: "Stopped", organizationId: prairie, reason: "Gap" }
        ])
        expect(kept).toEqual(before)
        expect([there, repaired.kind, here]).toEqual([true, "Current", true])
      })
    )

    test.effect(
      "stops when the last changes are gone and nothing is left to read",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Feed> {
        const inventory = yield* InventoryMemory
        yield* bothCurrent
        yield* put({ organizationId: prairie, sku: "AAA-0002", unitCost: "1" })
        yield* inventory.lose(prairie)
        const outcomes = yield* relayAll(pages)
        expect(A.last(outcomes)).toEqual(O.some({ kind: "Stopped", organizationId: prairie, reason: "Gap" }))
      })
    )

    test.effect(
      "stops only the organization with a change it cannot read",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Feed> {
        const inventory = yield* InventoryMemory
        yield* bothCurrent
        yield* inventory.spoil(northline)
        yield* put({ organizationId: prairie, sku: "AAA-0002", unitCost: "1" })
        const outcomes = yield* relayAll(pages)
        const held = yield* complete(prairie)
        expect(outcomes).toEqual([
          { kind: "Stopped", organizationId: northline, reason: "Unreadable" },
          expect.objectContaining({ kind: "Current", organizationId: prairie })
        ])
        expect(held).toBe(true)
      })
    )

    test.effect(
      "builds a new generation when the database was replaced",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Feed> {
        const inventory = yield* InventoryMemory
        const copies = yield* ComparisonCopy
        yield* bothCurrent
        const before = yield* copies.published(prairie)
        yield* inventory.startAgain
        yield* put({ organizationId: northline, sku: "ZZZ-0001", unitCost: "1" })
        yield* put({ organizationId: prairie, sku: "ZZZ-0001", unitCost: "1" })
        const outcomes = yield* relayAll(pages)
        const after = yield* copies.published(prairie)
        const held = yield* complete(prairie)
        expect(kinds(outcomes)).toEqual(["Current", "Current"])
        expect(held).toBe(true)
        expect(O.map(after, Struct.get("generation"))).not.toEqual(O.map(before, Struct.get("generation")))
      })
    )

    test.effect(
      "builds the copy anew when it holds something else at the same position",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Feed> {
        const log = yield* ChangeLog
        const copies = yield* ComparisonCopy
        const reconciliation = yield* Reconciliation
        const generation = yield* bothCurrent.pipe(
          Effect.andThen(copies.published(prairie)),
          Effect.map(O.map(Struct.get("generation")))
        )
        const head = yield* log.open(prairie)
        const wrong = yield* itemOf({ sku: "AAA-0001", unitCost: "12.34" })
        yield* Effect.forEach(
          O.toArray(generation),
          Effect.fnUntraced(function* (id): Effect.fn.Return<void, StorageUnavailable> {
            yield* copies.begin({ generation: id, head })
            yield* copies.fill({ organizationId: prairie, generation: id, items: [wrong], last: true })
          }),
          { concurrency: 1 }
        )
        const found = yield* reconciliation.compare(prairie)
        const outcomes = yield* relayAll(pages)
        const held = yield* complete(prairie)
        expect(found.kind).toBe("Differs")
        expect(kinds(outcomes)).toEqual(["Current", "Current"])
        expect(held).toBe(true)
      })
    )

    test.effect(
      "builds the copy anew when it is ahead of the log",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Feed> {
        const log = yield* ChangeLog
        const copies = yield* ComparisonCopy
        const generation = ComparisonGenerationId.make("10000000-0000-4000-8000-000000000001")
        yield* put({ organizationId: prairie, sku: "AAA-0001", unitCost: "1" })
        const head = yield* log.open(prairie)
        const ahead = ScopeHead.make(Struct.assign(head, { position: LogPosition.make(head.position + 5) }))
        yield* copies.begin({ generation, head: ahead })
        yield* copies.fill({ organizationId: prairie, generation, items: [], last: true })
        const outcomes = yield* relayAll(pages)
        const held = yield* complete(prairie)
        expect(kinds(outcomes)).toEqual(["Current"])
        expect(held).toBe(true)
      })
    )

    test.effect(
      "stops when a fresh build does not match either, and leaves what was published",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Feed> {
        const copies = yield* ComparisonCopy
        yield* bothCurrent
        const before = yield* copies.published(prairie)
        const differs = Reconciliation.of({
          compare: Effect.fn("Reconciliation.compare")(() => Effect.succeed(Reconciled.cases.Differs.make({})))
        })
        const outcomes = yield* relayAll(pages).pipe(Effect.provideService(Reconciliation, differs))
        const after = yield* copies.published(prairie)
        const held = yield* complete(prairie)
        const reasons = A.map(
          outcomes,
          RelayOutcome.matchOrElse({ Stopped: ({ reason }) => reason }, ({ kind }) => kind)
        )
        expect(reasons).toEqual(["Differs", "Differs"])
        expect(held).toBe(true)
        expect(after).toEqual(before)
      })
    )

    test.effect(
      "starts over a build that was left half filled",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Feed> {
        const log = yield* ChangeLog
        yield* put({ organizationId: prairie, sku: "AAA-0001", unitCost: "1" })
        const broken = yield* backfill({ organizationId: prairie, take: 1 }).pipe(
          Effect.provideService(
            ChangeLog,
            ChangeLog.of({
              ...log,
              scan: Effect.fn("ChangeLog.scan")((asked) =>
                O.match(asked.after, { onNone: () => log.scan(asked), onSome: () => unreadable })
              )
            })
          ),
          Effect.isFailure
        )
        const outcomes = yield* relayAll(pages)
        const held = yield* complete(prairie)
        expect([broken, held]).toEqual([true, true])
        expect(kinds(outcomes)).toEqual(["Current"])
      })
    )

    test.effect(
      "publishes a copy of nothing for an organization without items",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Feed> {
        const copies = yield* ComparisonCopy
        const outcome = yield* backfill({ organizationId: prairie, take: 2 })
        const published = yield* copies.published(prairie)
        expect(outcome.kind).toBe("Current")
        expect(O.map(published, ({ cut }) => cut.count)).toEqual(O.some(0))
      })
    )

    test.effect(
      "drops the copy of an organization the inventory no longer has",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Feed> {
        const inventory = yield* InventoryMemory
        const copies = yield* ComparisonCopy
        yield* bothCurrent
        yield* inventory.depart(prairie)
        const outcomes = yield* relayAll(pages)
        const left = yield* copies.organizations({ after: O.none(), take: 5 })
        expect(kinds(outcomes)).toEqual(["Current", "Dropped"])
        expect(left).toEqual([northline])
      })
    )

    test.effect(
      "lets a member read their own organization's published build and no unfinished one",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure | Cause.NoSuchElementError, Feed> {
        const log = yield* ChangeLog
        const copies = yield* ComparisonCopy
        const scopes = yield* ShapeScope
        yield* put({ organizationId: northline, sku: "AAA-0001", unitCost: "1" })
        yield* relayAll(pages)
        const before = yield* scopes.of(editor)
        yield* backfill({ organizationId: prairie, take: 2 })
        const published = yield* copies.published(prairie).pipe(Effect.flatMap(Effect.fromOption))
        const own = yield* scopes.of(editor)
        const head = yield* log.open(prairie)
        const other = yield* copies.published(northline)
        yield* other.pipe(
          O.toArray,
          Effect.forEach(({ generation }) => copies.begin({ generation, head }), { concurrency: 1 })
        )
        const during = yield* scopes.of(editor)
        const expected = O.some({ organizationId: prairie, generation: published.generation })
        expect(before).toEqual(O.none())
        expect([own, during]).toEqual([expected, expected])
      })
    )
  })
}
