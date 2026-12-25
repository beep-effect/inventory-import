/**
 * What may leave the catalog after an import or a take-back.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import { assertSuccess } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { fieldsOf } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { RowId } from "@inventory/catalog-contract/values/RowId.id"
import { confirmPlan } from "@inventory/catalog-domain/Confirm/Confirm.rules"
import {
  CatalogueAction,
  CatalogueEntry,
  CatalogueKey,
  CatalogueResult
} from "@inventory/catalog-domain/Import/values/CatalogueEntry.value"
import { ItemWriteSkip } from "@inventory/catalog-domain/Import/values/ItemWriteTotals.value"
import { ItemKept, TakeBackWalk } from "@inventory/catalog-domain/Import/values/TakeBackWalk.value"
import { confirmedEntry, takenBackEntry } from "@inventory/catalog-domain/Item/CatalogueCapture.rules"
import { PlannedRow } from "@inventory/catalog-domain/values/PlannedRow.value"
import { OrganizationId } from "@inventory/kernel/Ids"
import { Invariant } from "@inventory/kernel/Invariant"

import { TakeBackStep, Walked, WriteOutcome } from "../src/internal/catalogueSteps.ts"
import { confirmStock, reviewForConfirm } from "./confirmFixture.ts"

const owner = {
  organizationId: OrganizationId.make("org_prairie"),
  importId: ImportId.make("00000000-0000-4000-8000-000000000018")
}
const key = CatalogueKey.make({ ...owner, change: 1 })
const next = CatalogueKey.make({ ...owner, change: 2 })

it.effect(
  "keeps each accepted version of the same SKU in order and leaves no room for the staged row or author",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const fields = A.head(confirmStock).pipe(O.getOrThrow, fieldsOf)
    const result = CatalogueResult.cases.ImportIn.make({ created: 1, updated: 1, already: 2, notImported: 3 })
    const actions = [
      CatalogueAction.cases.Created.make({ version: "plan/2/0", fields }),
      CatalogueAction.cases.Updated.make({ version: "plan/3/0", fields })
    ]
    const file = yield* CatalogueEntry.encodeEffect(CatalogueEntry.make({ key, result, actions }))
    const encoded = yield* S.encodeEffect(S.Array(CatalogueAction))(actions)
    expect(file.actions).toEqual(encoded)
    expect(file.actions).toMatchObject([
      { version: "plan/2/0", fields: { sku: fields.sku } },
      { version: "plan/3/0", fields: { sku: fields.sku } }
    ])
    expect(CatalogueEntry.decodeUnknownOption({ ...file, actions: A.take(file.actions, 1) })).toEqual(O.none())
    const read = CatalogueEntry.decodeUnknownOption({ ...file, by: "Ana", rows: ["original row"] })
    const saved = yield* read.pipe(O.getOrThrow, CatalogueEntry.encodeEffect)
    expect(saved).toEqual(file)
  })
)

it("keeps a zero-write result under its own positive change", () => {
  const result = CatalogueResult.cases.ImportIn.make({ created: 0, updated: 0, already: 1, notImported: 2 })
  const empty = { key, result, actions: [] }
  expect(CatalogueEntry.decodeUnknownOption(empty)).toEqual(O.some(CatalogueEntry.make(empty)))
  expect(CatalogueEntry.decodeUnknownOption({ ...empty, key: { ...owner, change: 0 } })).toEqual(O.none())
})

it("records a restore before its removal and distinguishes both reasons for keeping an item", () => {
  const result = CatalogueResult.cases.ImportTakenBack.make({ removed: 1, restored: 1, kept: 1, keptReplaced: 1 })
  const actions = [
    CatalogueAction.cases.Restored.make({ sku: "AAA-0001", after: "plan/3/0", version: "plan/2/0" }),
    CatalogueAction.cases.Removed.make({ sku: "AAA-0001", after: "plan/2/0" }),
    CatalogueAction.cases.Kept.make({ sku: "AAA-0002", after: "plan/4/0", why: "CreatedChangedSince" }),
    CatalogueAction.cases.Kept.make({ sku: "AAA-0003", after: "plan/5/0", why: "ReplacedChangedSince" })
  ]
  const file = { key: next, result, actions }
  expect(CatalogueEntry.decodeUnknownOption(file)).toEqual(O.some(CatalogueEntry.make(file)))
  expect(CatalogueEntry.decodeUnknownOption({ ...file, result: { ...result, kept: 2, keptReplaced: 0 } })).toEqual(
    O.none()
  )
})

it.effect(
  "joins the recorded decisions of the item commands to their original plan even after an update lost its version check",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const plan = confirmPlan({
      draft: owner.importId,
      review: reviewForConfirm({ storedItems: confirmStock, out: false }),
      authors: { "row-3": "Other person" }
    })
    const confirmId = ConfirmId.make("00000000-0000-4000-8000-000000000019")
    const result = { created: 1, updated: 0, already: 1, notImported: 2 }
    const wrong = CatalogueKey.make({ ...owner, organizationId: OrganizationId.make("org_northline"), change: 1 })
    const created = WriteOutcome.cases.Created.make({})
    const skippedUpdate = WriteOutcome.cases.Skipped.make({
      detail: ItemWriteSkip.make({ row: RowId.make("row-3"), why: "ChangedSince" })
    })
    const skippedCreate = WriteOutcome.cases.Skipped.make({
      detail: ItemWriteSkip.make({ row: RowId.make("row-2"), why: "AlreadyThere" })
    })
    const rejected = yield* Effect.exit(
      confirmedEntry({
        owner,
        key: wrong,
        plan,
        confirmId,
        outcomes: [created, skippedUpdate],
        result
      })
    )
    assertSuccess(
      Exit.findDefect(rejected),
      Invariant.make({ message: "An import history result does not match its work" })
    )
    const received = yield* confirmedEntry({
      owner,
      key,
      plan,
      confirmId,
      outcomes: [created, skippedUpdate],
      result
    })
    const ready = yield* A.findFirst(plan.rows, PlannedRow.guards.Ready).pipe(Effect.fromOption, Effect.orDie)
    expect(received.actions).toMatchObject([{ fields: { sku: "AAA-0001", name: "Crate" } }])
    expect(received.actions).toEqual([
      CatalogueAction.cases.Created.make({
        version: `${confirmId}/2/0`,
        fields: ready.item
      })
    ])
    const replaced = yield* confirmedEntry({
      owner,
      key,
      plan,
      confirmId,
      outcomes: [skippedCreate, WriteOutcome.cases.Updated.make({})],
      result: { created: 0, updated: 1, already: 2, notImported: 1 }
    })
    const update = yield* A.findFirst(plan.rows, PlannedRow.guards.Update).pipe(Effect.fromOption, Effect.orDie)
    expect(replaced.actions).toMatchObject([{ fields: { sku: "AAA-0002", name: "Bolt" } }])
    expect(replaced.actions).toEqual([
      CatalogueAction.cases.Updated.make({
        version: `${confirmId}/3/0`,
        fields: update.item
      })
    ])
  })
)

it.effect(
  "records a correction without a kept item's later values or the plan's row references",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const detail = ItemKept.make({ row: RowId.make("row-3"), why: "ReplacedChangedSince" })
    const walk = TakeBackWalk.make({ removed: 1, restored: 1, kept: 0, keptReplaced: 1, keptRows: [detail] })
    for (const wrong of [
      CatalogueKey.make({ ...owner, organizationId: OrganizationId.make("org_northline"), change: 2 }),
      CatalogueKey.make({ ...owner, importId: ImportId.make("00000000-0000-4000-8000-000000000099"), change: 2 })
    ]) {
      const rejected = yield* Effect.exit(takenBackEntry({ owner, key: wrong, steps: [], outcomes: [], result: walk }))
      assertSuccess(
        Exit.findDefect(rejected),
        Invariant.make({ message: "An import history result does not match its work" })
      )
    }
    const first = { item: "org_prairie/AAA-0001", sku: "AAA-0001", row: RowId.make("row-2") }
    const second = { item: "org_prairie/AAA-0002", sku: "AAA-0002", row: detail.row }
    const entry = yield* takenBackEntry({
      owner,
      key: next,
      steps: [
        TakeBackStep.cases.Restore.make({ ...first, after: "second", version: "first", fields: "{}" }),
        TakeBackStep.cases.Restore.make({ ...second, after: "third", version: "old", fields: "{}" }),
        TakeBackStep.cases.Remove.make({ ...first, after: "first" })
      ],
      outcomes: [Walked.cases.Restored.make({}), Walked.cases.Kept.make({ detail }), Walked.cases.Removed.make({})],
      result: walk
    })
    expect(entry.actions).toEqual([
      CatalogueAction.cases.Restored.make({ sku: "AAA-0001", after: "second", version: "first" }),
      CatalogueAction.cases.Kept.make({ sku: "AAA-0002", after: "third", why: "ReplacedChangedSince" }),
      CatalogueAction.cases.Removed.make({ sku: "AAA-0001", after: "first" })
    ])
    const file = yield* CatalogueEntry.encodeEffect(entry)
    expect(file.result).toStrictEqual(
      CatalogueResult.cases.ImportTakenBack.make({ removed: 1, restored: 1, kept: 0, keptReplaced: 1 })
    )
    expect(CatalogueEntry.decodeUnknownOption(file)).toEqual(O.some(entry))
  })
)
