/**
 * A take-back on the catalog's own model, as a host builds it (`Catalog.layer(CatalogHandlers)` on the memory host over
 * the ports' twins): a confirm writes one item and replaces one, the take-back is pressed, the registered policy
 * `TakeBackItemsOnTakenBack` starts the walk `TakeBackItems`, the walk records `ItemsTakenBack`, and the import can be
 * reopened. Without the walk registered the import is refused `StillBeingTakenBack` for ever. Said plainly: tests of
 * what each valid act does, not a proof; the saga and the policy have no rule the prover reads.
 *
 * The one thing not to break: an item someone changed since the import wrote it is counted kept and named by its
 * row, and the reopen still goes through. Where D1 kept an item the model never saw changed (an edit on the Items
 * page, until `EditItem` at move 4), D1's take-back stands and the walk logs the disagreement once.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Layer from "effect/Layer"
import * as Logger from "effect/Logger"
import * as O from "effect/Option"
import type * as R from "effect/Record"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Struct from "effect/Struct"
import * as TestClock from "effect/testing/TestClock"

import * as InMemory from "@alchemy.run/domain/InMemory"

import { withStatics } from "@beep/schema/SchemaUtils"

import { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import { fieldsOf } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { RowId } from "@inventory/catalog-contract/values/RowId.id"
import { Actor, CurrentActor } from "@inventory/catalog-domain/Actor/Actor.context"
import { Catalog, CatalogHandlers } from "@inventory/catalog-domain/Catalog.model"
import { confirmPlan } from "@inventory/catalog-domain/Confirm/Confirm.rules"
import { ConfirmPlanStoreMemory } from "@inventory/catalog-domain/Confirm/ConfirmPlanStore.memory"
import { ConfirmPlanStore } from "@inventory/catalog-domain/Confirm/ConfirmPlanStore.port"
import { StagedConfirmPlan } from "@inventory/catalog-domain/Confirm/values/StagedConfirmPlan.value"
import { StagedReplacement } from "@inventory/catalog-domain/Confirm/values/StagedReplacement.value"
import { draftRowsMemory } from "@inventory/catalog-domain/Draft/DraftStore.memory"
import { importResultsMemory } from "@inventory/catalog-domain/Draft/ImportResultStore.memory"
import { Import } from "@inventory/catalog-domain/Import/Import.aggregate"
import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
import * as ConfirmImport from "@inventory/catalog-domain/Import/commands/ConfirmImport.command"
import * as ReopenImport from "@inventory/catalog-domain/Import/commands/ReopenImport.command"
import * as TakeBackImport from "@inventory/catalog-domain/Import/commands/TakeBackImport.command"
import * as ImportStaged from "@inventory/catalog-domain/Import/events/ImportStaged.event"
import { HeldItemsMemory } from "@inventory/catalog-domain/Item/HeldItems.memory"
import { Item } from "@inventory/catalog-domain/Item/Item.aggregate"
import { itemRowsMemory } from "@inventory/catalog-domain/Item/ItemRowStore.memory"
import * as CreateItem from "@inventory/catalog-domain/Item/commands/CreateItem.command"
import * as ReplaceItem from "@inventory/catalog-domain/Item/commands/ReplaceItem.command"
import { suggestionPassTwins } from "@inventory/catalog-domain/Suggestion/SuggestionPass.memory"
import { PlannedRow } from "@inventory/catalog-domain/values/PlannedRow.value"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { TakeBackItems } from "../src/Item/TakeBackItems.saga.ts"
import { confirmStock, confirmTable, reviewForConfirm } from "./confirmFixture.ts"
import { EveryoneStillIn } from "./session.ts"

const organizationId = "org_prairie"
const by = "ana"
const owner = Actor.make({ organizationId, memberId: by, name: "Ana", role: "editor", agent: O.none() })
const editor = Actor.make(Struct.assign(owner, { memberId: "dana", name: "Dana" }))
const importId = ImportId.make("00000000-0000-4000-8000-000000000231")
const seedImport = ImportId.make("00000000-0000-4000-8000-000000000232")
const confirmId = ConfirmId.make("00000000-0000-4000-8000-000000000233")
// Row 2 is created, row 3 replaces the stored bolt, row 4 is already there, row 5 is not imported.
const plan = confirmPlan({
  draft: importId,
  review: reviewForConfirm({ storedItems: confirmStock, out: false }),
  authors: {}
})
const itemText = S.fromJsonString(ItemFields).pipe(
  withStatics((schema) => ({
    encodeEffect: S.encodeEffect(schema)
  }))
)

/** What a run leaves to look at. */
type Ran = {
  /** The walk's status, as the registered saga answers it. */
  readonly walk: unknown
  /** The import once the walk has had its time. */
  readonly walked: ImportState.State
  /** The reopen's answer: a success, or the refusal that stood. */
  readonly reopened: Exit.Exit<unknown, unknown>
  /** The import after the reopen. */
  readonly after: ImportState.State
  /** Each warning logged while it ran, with what it named. */
  readonly warned: ReadonlyArray<{ readonly message: unknown; readonly annotations: R.ReadonlyRecord<string, unknown> }>
}

/**
 * How the created item stands at the press: as written; changed in the model (an edit the model saw); or kept by D1
 * alone, so the endpoint sends D1's count of one kept while the model holds it unchanged.
 */
type Edit = "None" | "InModel" | "InD1Only"

/**
 * Confirms the plan on the hosted `Catalog` (the bolt stored first, as the replace expects), lets the items be written,
 * edits the created item when asked, presses Take back, lets the walk run, and reopens.
 */
const takenBackThenReopened = Effect.fnUntraced(function* (
  edit: Edit
): Effect.fn.Return<Ran, StorageUnavailable, Scope.Scope> {
  const warned: Array<Ran["warned"][number]> = []
  const keepingWarnings = Logger.layer([
    Logger.map(Logger.formatStructured, ({ level, message, annotations }) => {
      if (level === "WARN") warned.push({ message, annotations })
    })
  ])
  const memory = yield* Effect.clockWith((clock) =>
    Effect.succeed(InMemory.make({ manual: true, now: () => clock.currentTimeMillisUnsafe() }))
  )
  const model = yield* Layer.build(
    Catalog.layer(CatalogHandlers).pipe(
      Layer.provide(memory.layer),
      Layer.provide(suggestionPassTwins),
      Layer.provide(EveryoneStillIn),
      Layer.provideMerge(Layer.provideMerge(importResultsMemory, ConfirmPlanStoreMemory)),
      Layer.provide(Layer.provideMerge(HeldItemsMemory, itemRowsMemory)),
      Layer.provide(draftRowsMemory),
      Layer.provide(keepingWarnings)
    )
  ).pipe(Effect.orDie)
  const imports = Context.get(model, Import)
  const items = Context.get(model, Item)
  const tick = memory.control.drain.pipe(Effect.andThen(TestClock.adjust("100 millis")))
  const update = yield* A.findFirst(plan.rows, PlannedRow.guards.Update).pipe(Effect.fromOption, Effect.orDie)
  const ready = yield* A.findFirst(plan.rows, PlannedRow.guards.Ready).pipe(Effect.fromOption, Effect.orDie)
  const bolt = yield* A.findFirst(confirmStock, (item) => item.sku === update.sku).pipe(Effect.fromOption, Effect.orDie)
  const original = yield* itemText.encodeEffect(fieldsOf(bolt)).pipe(Effect.orDie)
  yield* items
    .send(
      CreateItem.Command.make({
        organizationId,
        sku: bolt.sku,
        fields: original,
        version: "reviewed",
        importId: seedImport,
        confirm: "seed",
        row: 1,
        part: 0
      })
    )
    .pipe(Effect.provideService(CurrentActor, owner), Effect.orDie)
  yield* Context.get(model, ConfirmPlanStore).stage({
    organizationId,
    plan: StagedConfirmPlan.make({
      commandId: confirmId,
      seen: 0,
      planAt: 0,
      shown: "reviewed",
      digest: "reviewed",
      plan,
      replacements: [
        StagedReplacement.make({
          row: RowId.make(`row-${update.rowNumber}`),
          itemId: bolt.id,
          revision: bolt.revision,
          version: O.some("reviewed")
        })
      ]
    })
  })
  yield* imports
    .import(
      Import.ref(importId),
      [
        ImportStaged.Event.make({
          organizationId,
          fileName: confirmTable.fileName,
          rows: plan.rows.length,
          columns: "by heading",
          by
        })
      ],
      { commandId: "stage-test" }
    )
    .pipe(Effect.orDie)
  yield* imports
    .send(
      ConfirmImport.Command.make({
        importId,
        planId: confirmId,
        seen: 0,
        planAt: 0,
        shown: "reviewed",
        plan: "reviewed",
        created: 1,
        updated: 1,
        already: 1,
        notImported: 1
      }),
      { commandId: confirmId }
    )
    .pipe(Effect.provideService(CurrentActor, owner), Effect.orDie)
  yield* Effect.repeat(tick, { times: 5 })
  // Dana edits the item the import created: it is on a version the import did not make.
  if (edit === "InModel") {
    const stored = yield* items.get(Item.ref(`${organizationId}/${ready.sku}`))
    const fields = yield* itemText
      .encodeEffect(ItemFields.make(Struct.assign(ready.item, { name: "Edited by Dana" })))
      .pipe(Effect.orDie)
    yield* items
      .send(
        ReplaceItem.Command.make({
          organizationId,
          sku: ready.sku,
          expect: stored.status === "Stored" ? stored.version : "",
          fields,
          version: "edited",
          importId: seedImport,
          confirm: "edit"
        })
      )
      .pipe(Effect.provideService(CurrentActor, editor), Effect.orDie)
  }
  yield* imports
    .send(TakeBackImport.Command.make({ importId, seen: 1, kept: edit === "None" ? 0 : 1, keptReplaced: 0 }))
    .pipe(Effect.provideService(CurrentActor, owner), Effect.orDie)
  yield* Effect.repeat(tick, { times: 8 })
  const walk = yield* Context.get(model, TakeBackItems).get(`takeback:${importId}:2`).status
  const walked = yield* imports.get(Import.ref(importId))
  const reopened = yield* imports
    .send(ReopenImport.Command.make({ importId, seen: 2 }))
    .pipe(Effect.provideService(CurrentActor, owner), Effect.exit)
  const after = yield* imports.get(Import.ref(importId))
  return { walk, walked, reopened, after, warned }
})

describe("a take-back on the hosted Catalog", () => {
  it.effect(
    "walks the items, records ItemsTakenBack, and the import is then reopened",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, Scope.Scope> {
      const run = yield* takenBackThenReopened("None")
      expect(Exit.isSuccess(run.reopened), String(run.reopened)).toBe(true)
      expect(run.walk).toMatchObject({
        result: { removed: 1, restored: 1, kept: 0, keptReplaced: 0, keptRows: [] }
      })
      expect(run.walked).toMatchObject({ status: "TakenBack", tookBackAt: 2, walkedAt: 2, removed: 1, kept: 0 })
      expect(ImportState.itemsBeingTakenBack(run.walked)).toBe(false)
      expect(run.after).toMatchObject({ status: "Open" })
      expect(run.warned).toEqual([])
    })
  )

  it.effect(
    "an item edited since the confirm is counted kept and named by its row, and the reopen still goes through",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, Scope.Scope> {
      const run = yield* takenBackThenReopened("InModel")
      expect(Exit.isSuccess(run.reopened), String(run.reopened)).toBe(true)
      expect(run.walk).toMatchObject({
        result: {
          removed: 0,
          restored: 1,
          kept: 1,
          keptReplaced: 0,
          keptRows: [{ row: "row-2", why: "CreatedChangedSince" }]
        }
      })
      expect(run.walked).toMatchObject({ status: "TakenBack", walkedAt: 2, removed: 0, kept: 1, inForce: 1 })
      expect(run.after).toMatchObject({ status: "Open" })
      expect(run.warned).toEqual([])
    })
  )

  it.effect(
    "an item D1 kept and the model never saw changed is removed by the walk, and the disagreement is logged once",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, Scope.Scope> {
      const run = yield* takenBackThenReopened("InD1Only")
      expect(Exit.isSuccess(run.reopened), String(run.reopened)).toBe(true)
      expect(run.walk).toMatchObject({ result: { removed: 1, restored: 1, kept: 0, keptRows: [] } })
      expect(run.warned).toEqual([
        {
          message:
            'The catalog\'s model and D1 disagree: D1\'s write goes ahead {"d1":{"removed":0,"kept":1},"model":{"removed":1,"kept":0}}',
          annotations: expect.objectContaining({ "import.id": importId, "import.revision": 2 })
        }
      ])
    })
  )
})
