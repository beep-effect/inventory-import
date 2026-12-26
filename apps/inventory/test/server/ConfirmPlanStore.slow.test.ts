/**
 * The same confirm-plan store cases over the memory twin and local D1 with the real migrations.
 *
 * @packageDocumentation
 */

import { expect, it, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as BigDecimal from "effect/BigDecimal"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as TestClock from "effect/testing/TestClock"

import { firstDivergence } from "@beep/layer-tests/FirstDivergence"
import { providedBy } from "@beep/layer-tests/ProvidedBy"

import { Change } from "@inventory/catalog-contract/Import/values/Change.value"
import { ProposalEvidence } from "@inventory/catalog-contract/Import/values/ProposalEvidence.value"
import { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import { active } from "@inventory/catalog-contract/Item/values/Stocking.value"
import { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { ItemId } from "@inventory/catalog-contract/values/ItemId.id"
import { RowId } from "@inventory/catalog-contract/values/RowId.id"
import { ConfirmPlanStoreMemory } from "@inventory/catalog-domain/Confirm/ConfirmPlanStore.memory"
import { ConfirmPlanStore } from "@inventory/catalog-domain/Confirm/ConfirmPlanStore.port"
import { ConfirmPlanExpiryPage } from "@inventory/catalog-domain/Confirm/values/ExpiringConfirmPlan.value"
import { StagedConfirmPlan } from "@inventory/catalog-domain/Confirm/values/StagedConfirmPlan.value"
import { StagedReplacement } from "@inventory/catalog-domain/Confirm/values/StagedReplacement.value"
import { ConfirmPlan } from "@inventory/catalog-domain/values/ConfirmPlan.value"
import { PlannedChange, PlannedRow } from "@inventory/catalog-domain/values/PlannedRow.value"
import { ConfirmPlanStoreD1 } from "@inventory/catalog-host/ConfirmPlanStoreD1"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { TestDatabase } from "./support/app.ts"
import { emptyPlanOf } from "./support/emptyPlan.ts"

const prairie = "org_prairie"
const northline = "org_northline"
const emptyId = ConfirmId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c60")
const largeId = ConfirmId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c61")
const racingId = ConfirmId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c62")
const sharedId = ConfirmId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c63")
const draft = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c64")

const largePlan = ({
  commandId,
  digest
}: {
  readonly commandId: ConfirmId
  readonly digest: string
}): StagedConfirmPlan =>
  StagedConfirmPlan.make(
    Struct.assign(emptyPlanOf({ importId: draft, commandId, digest }), {
      plan: ConfirmPlan.make({
        draft,
        rows: A.makeBy(1_000, (index) =>
          PlannedRow.cases.Already.make({
            rowNumber: index + 2,
            part: 0,
            sku: `SKU-${index}`,
            name: `Row ${index}`,
            reason: Str.repeat(1_100)("é")
          })
        )
      }),
      replacements: A.makeBy(2, (index) =>
        StagedReplacement.make({
          row: RowId.make(`row-${index + 2}`),
          itemId: ItemId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c65"),
          revision: index + 1,
          // One replacement of an item the Item aggregate held when the plan was staged, one of an item it did not.
          version: index === 0 ? O.some("v-staged") : O.none()
        })
      )
    })
  )

const stores: ReadonlyArray<readonly [string, Layer.Layer<ConfirmPlanStore>]> = [
  ["memory", ConfirmPlanStoreMemory],
  ["D1", ConfirmPlanStoreD1.pipe(Layer.provide(TestDatabase))]
]

for (const [name, store] of stores) {
  layer(store)(name, (it) => {
    it.effect(
      "pages expired plans across organizations in tenant order",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, ConfirmPlanStore> {
        const plans = yield* ConfirmPlanStore
        const commandId = ConfirmId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c67")
        const plan = emptyPlanOf({ importId: draft, commandId, digest: "expiry-page" })
        yield* plans.stage({ organizationId: prairie, plan })
        yield* TestClock.adjust("1 second")
        yield* plans.stage({ organizationId: northline, plan })
        const now = yield* DateTime.now
        const page = ConfirmPlanExpiryPage.make({
          before: DateTime.add(now, { milliseconds: 1 }),
          after: O.none(),
          take: 1
        })
        // At the cutoff only the earlier plan is expired, even though its organization sorts last.
        const strictlyOlder = yield* plans.expired(ConfirmPlanExpiryPage.make(Struct.assign(page, { before: now })))
        expect(A.head(strictlyOlder)).toMatchObject(O.some({ organizationId: prairie }))
        const first = yield* plans.expired(page)
        const cursor = A.head(first)
        expect(cursor).toMatchObject(O.some({ organizationId: northline }))
        const second = yield* plans.expired(ConfirmPlanExpiryPage.make(Struct.assign(page, { after: cursor })))
        expect(A.head(second)).toMatchObject(O.some({ organizationId: prairie }))
      })
    )
    it.effect(
      "returns none before staging and reads back an empty plan",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, ConfirmPlanStore> {
        const plans = yield* ConfirmPlanStore
        const empty = emptyPlanOf({ importId: draft, commandId: emptyId, digest: "empty" })
        const key = { organizationId: prairie, commandId: emptyId }
        const before = yield* plans.get(key)
        const staged = yield* plans.stage({ organizationId: prairie, plan: empty })
        const after = yield* plans.get(key)
        expect(before).toEqual(O.none())
        expect(staged).toEqual(empty)
        expect(after).toEqual(O.some(empty))
      })
    )
    it.effect(
      "preserves typed proposal evidence when the staged plan is read again",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, ConfirmPlanStore> {
        const plans = yield* ConfirmPlanStore
        const commandId = ConfirmId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c69")
        const key = { organizationId: prairie, commandId }
        const item = ItemFields.make({
          sku: "AAA-0001",
          name: "Oak Crate",
          description: O.none(),
          category: "Packaging",
          uom: "EA",
          unitCost: BigDecimal.make(125n, 1),
          quantityOnHand: 10,
          reorderPoint: O.none(),
          stocking: active,
          lotTracked: false,
          tags: [],
          firstReceivedOn: O.none(),
          dimensions: O.none(),
          vendors: []
        })
        const row = PlannedRow.cases.Ready.make({
          rowNumber: 2,
          part: 0,
          sku: item.sku,
          name: item.name,
          item,
          changes: [
            PlannedChange.make({
              change: Change.cases.AcceptedProposal.make({
                field: "name",
                from: " Oak Crate ",
                to: "Oak Crate",
                source: "Rule",
                confidence: O.some("High"),
                basis: ProposalEvidence.cases.TrimSpaces.make({ cell: " Oak Crate ", rows: 1 })
              }),
              decidedByName: O.some("Stock editor")
            })
          ]
        })
        const plan = StagedConfirmPlan.make(
          Struct.assign(emptyPlanOf({ importId: draft, commandId, digest: "with-basis" }), {
            plan: ConfirmPlan.make({ draft, rows: [row] })
          })
        )
        const staged = yield* plans.stage({ ...key, plan })
        const saved = yield* plans.get(key)
        expect(saved).toEqual(O.some(staged))
        expect(staged.plan.rows).toEqual([row])
      })
    )
    it.effect(
      "keeps all rows and replacements in order across D1-sized pieces",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, ConfirmPlanStore> {
        const plans = yield* ConfirmPlanStore
        const large = largePlan({ commandId: largeId, digest: "large" })
        const staged = yield* plans.stage({ organizationId: prairie, plan: large })
        const saved = yield* plans.get({ organizationId: prairie, commandId: largeId })
        expect(staged).toEqual(large)
        expect(saved).toEqual(O.some(large))
        expect(O.map(saved, (plan) => A.map(plan.replacements, (replacement) => replacement.version))).toEqual(
          O.some([O.some("v-staged"), O.none()])
        )
      })
    )
    it.effect(
      "concurrent stages and a later retry return the same complete first plan",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, ConfirmPlanStore> {
        const plans = yield* ConfirmPlanStore
        const first = emptyPlanOf({ importId: draft, commandId: racingId, digest: "empty" })
        const second = largePlan({ commandId: racingId, digest: "with rows" })
        const [left, right] = yield* Effect.all(
          [
            plans.stage({ organizationId: prairie, plan: first }),
            plans.stage({ organizationId: prairie, plan: second })
          ],
          {
            concurrency: "unbounded"
          }
        )
        expect([first, second]).toContainEqual(left)
        expect(right).toEqual(left)
        const retried = yield* plans.stage({
          organizationId: prairie,
          plan: emptyPlanOf({ importId: draft, commandId: racingId, digest: "retry" })
        })
        const saved = yield* plans.get({ organizationId: prairie, commandId: racingId })
        expect(retried).toEqual(left)
        expect(saved).toEqual(O.some(left))
      })
    )
    it.effect(
      "the same command id in two organizations identifies two separate plans",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, ConfirmPlanStore> {
        const plans = yield* ConfirmPlanStore
        const one = emptyPlanOf({ importId: draft, commandId: sharedId, digest: "prairie" })
        const two = emptyPlanOf({ importId: draft, commandId: sharedId, digest: "northline" })
        yield* plans.stage({ organizationId: prairie, plan: one })
        const before = yield* plans.get({ organizationId: northline, commandId: sharedId })
        const staged = yield* plans.stage({ organizationId: northline, plan: two })
        const saved = yield* plans.get({ organizationId: prairie, commandId: sharedId })
        expect(before).toEqual(O.none())
        expect(staged).toEqual(two)
        expect(saved).toEqual(O.some(one))
      })
    )
    it.effect(
      "sweep decisions apply only to the generation checked and a kept plan stays readable",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, ConfirmPlanStore> {
        const plans = yield* ConfirmPlanStore
        const commandId = ConfirmId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c66")
        const key = { organizationId: prairie, commandId }
        const first = emptyPlanOf({ importId: draft, commandId, digest: "first" })
        const otherTenant = emptyPlanOf({ importId: draft, commandId, digest: "northline" })
        yield* plans.stage({ ...key, plan: first })
        yield* plans.stage({ organizationId: northline, plan: otherTenant })
        const now = yield* DateTime.now
        const page = ConfirmPlanExpiryPage.make({
          before: DateTime.add(now, { milliseconds: 1 }),
          after: O.none(),
          take: 100
        })
        const belongs = (one: { readonly commandId: ConfirmId; readonly organizationId: string }) =>
          one.commandId === commandId && one.organizationId === prairie
        const found = yield* plans.expired(page)
        const candidate = yield* A.findFirst(found, belongs).pipe(Effect.fromOption, Effect.orDie)
        yield* plans.removeExpired(candidate)
        const removed = yield* plans.get(key)
        const untouched = yield* plans.get({ organizationId: northline, commandId })
        expect(removed).toEqual(O.none())
        expect(untouched).toEqual(O.some(otherTenant))
        const second = emptyPlanOf({ importId: draft, commandId, digest: "second" })
        yield* plans.stage({ ...key, plan: second })
        yield* plans.removeExpired(candidate)
        yield* plans.keepAccepted(candidate)
        const restagedAt = yield* DateTime.now
        const later = ConfirmPlanExpiryPage.make(
          Struct.assign(page, { before: DateTime.add(restagedAt, { milliseconds: 1 }) })
        )
        const current = yield* plans.expired(later)
        const restaged = yield* A.findFirst(current, belongs).pipe(Effect.fromOption, Effect.orDie)
        expect(restaged.generation).not.toBe(candidate.generation)
        yield* plans.keepAccepted(restaged)
        yield* plans.removeExpired(restaged)
        const unchecked = yield* plans.expired(later)
        expect(A.some(unchecked, belongs)).toBe(false)
        expect(A.some(unchecked, (one) => one.commandId === commandId && one.organizationId === northline)).toBe(true)
        const saved = yield* plans.get(key)
        expect(saved).toEqual(O.some(second))
      })
    )
  })
}

type PlanObservation = {
  readonly operation: string
  readonly observed: {
    readonly returned: StagedConfirmPlan
    readonly stored: O.Option<StagedConfirmPlan>
    readonly other: O.Option<StagedConfirmPlan>
  }
}

const firstPlan = emptyPlanOf({ importId: draft, commandId: sharedId, digest: "first" })
const replacement = emptyPlanOf({ importId: draft, commandId: sharedId, digest: "retry" })
const otherPlan = emptyPlanOf({ importId: draft, commandId: sharedId, digest: "other" })

const deliveries = Effect.fnUntraced(function* (): Effect.fn.Return<
  A.NonEmptyReadonlyArray<PlanObservation>,
  StorageUnavailable,
  ConfirmPlanStore
> {
  const plans = yield* ConfirmPlanStore
  const deliver = Effect.fnUntraced(function* ({
    operation,
    organizationId,
    plan
  }: {
    readonly operation: string
    readonly organizationId: string
    readonly plan: StagedConfirmPlan
  }): Effect.fn.Return<PlanObservation, StorageUnavailable> {
    const returned = yield* plans.stage({ organizationId, plan })
    const stored = yield* plans.get({ organizationId: prairie, commandId: sharedId })
    const other = yield* plans.get({ organizationId: northline, commandId: sharedId })
    return { operation, observed: { returned, stored, other } }
  })
  return [
    yield* deliver({ operation: "stage", organizationId: prairie, plan: firstPlan }),
    yield* deliver({ operation: "duplicate", organizationId: prairie, plan: firstPlan }),
    yield* deliver({ operation: "conflicting retry", organizationId: prairie, plan: replacement }),
    yield* deliver({ operation: "other organization", organizationId: northline, plan: otherPlan }),
    yield* deliver({ operation: "retry after other write", organizationId: prairie, plan: replacement })
  ]
})

it.effect(
  "memory and D1 agree on each return value and both tenants after every delivery",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable> {
    const expected = yield* deliveries().pipe(providedBy(ConfirmPlanStoreMemory))
    const actual = yield* deliveries().pipe(providedBy(ConfirmPlanStoreD1.pipe(Layer.provide(TestDatabase))))
    expect(firstDivergence({ expected, actual })).toEqual(O.none())
    const before = { returned: firstPlan, stored: O.some(firstPlan), other: O.none() }
    const after = { ...before, other: O.some(otherPlan) }
    expect(A.map(expected, (entry) => entry.observed)).toEqual([
      before,
      before,
      before,
      { ...after, returned: otherPlan },
      after
    ])

    // A last-write-wins response is wrong even if the database still holds the first plan.
    const broken = A.map(actual, (entry) =>
      entry.operation === "conflicting retry"
        ? { operation: entry.operation, observed: { ...entry.observed, returned: replacement } }
        : entry
    )
    expect(firstDivergence({ expected, actual: broken })).toMatchObject(
      O.some({ position: 3, actual: O.some({ operation: "conflicting retry" }) })
    )
  })
)
