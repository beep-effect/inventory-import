/**
 * Walks the items a take-back reaches, one durable step per item, and records what it did on the import. The one
 * thing not to break: an item someone changed since the import wrote it is kept, counted kept and named by its row,
 * and never fails the run.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Activity from "effect/workflow/Activity"
import type * as WorkflowEngine from "effect/workflow/WorkflowEngine"

import * as Domain from "@alchemy.run/domain"
import type { ConsistencyTimeout } from "@alchemy.run/domain/View"

import { rowId } from "@inventory/catalog-contract/Import/Decision.payload"
import { skuKey } from "@inventory/catalog-contract/Item/SkuKey.rules"
import { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import { Invariant } from "@inventory/kernel/Invariant"

import { Actor, CurrentActor } from "../Actor/Actor.context.ts"
import { ConfirmPlanStore } from "../Confirm/ConfirmPlanStore.port.ts"
import type { StagedConfirmPlan } from "../Confirm/values/StagedConfirmPlan.value.ts"
import { Import } from "../Import/Import.aggregate.ts"
import * as ImportState from "../Import/Import.state.ts"
import * as MarkItemsTakenBack from "../Import/commands/MarkItemsTakenBack.command.ts"
import { ItemKept, TakeBackWalk } from "../Import/values/TakeBackWalk.value.ts"
import { Change } from "../values/Change.value.ts"
import { ImportKey } from "../values/ImportKey.id.ts"
import { PlannedRow } from "../values/PlannedRow.value.ts"
import { RowKey } from "../values/RowKey.id.ts"
import { HeldItems } from "./HeldItems.port.ts"
import { Item } from "./Item.aggregate.ts"
import { ItemRows } from "./ItemRows.projection.ts"
import { Fields, SkuKey, Version, itemKeyOf } from "./ItemText.schema.ts"
import * as RemoveItem from "./commands/RemoveItem.command.ts"
import * as RestoreItem from "./commands/RestoreItem.command.ts"
import { ItemInstance } from "./values/ItemInstance.value.ts"

// One item to walk: a create to take out, or a replace to put back. `after` is the version the import's write made,
// which the item must still hold; `row` names the file's row it came from, as `CreateItems` names a row it skips.
const Step = S.TaggedUnion({
  Remove: { item: ItemInstance, sku: SkuKey, after: Version, row: RowKey },
  Restore: { item: ItemInstance, sku: SkuKey, after: Version, fields: Fields, version: Version, row: RowKey }
})
type Step = typeof Step.Type
const steps = S.Array(Step)

// What one step did.
const Walked = S.TaggedUnion({ Removed: {}, Restored: {}, Kept: { detail: ItemKept } })
type Walked = typeof Walked.Type

/**
 * **Details**
 *
 * The key is `takeback:${importId}:${change}`, so a second start for the same take-back is the same run. `since` is
 * the change of the import's take-back before this one (0 for none): the replacements of a confirm the screen saw
 * before it were walked by that take-back, so this one leaves them alone. `by` is the member who took the import back;
 * the walk acts as them.
 *
 * @category sagas
 * @since 0.0.0
 */
export class TakeBackItems extends Domain.Saga(
  "TakeBackItems",
  {
    key: S.String,
    input: {
      importId: ImportKey,
      organizationId: S.String,
      change: Change.annotateKey({ description: "The change the take-back was recorded at" }),
      since: Change.annotateKey({ description: "The change of the import's take-back before this one; 0 for none" }),
      by: S.String
    },
    result: TakeBackWalk.fields
  },
  { description: "Take out and put back the items a take-back reaches, and record on the import what was done" }
) {}

/**
 * The run: read what the take-back reaches, walk it one item at a time, then send `MarkItemsTakenBack`.
 *
 * **Details**
 *
 * The first step reads the items through `HeldItems` (the import's stored creates and its replacements not put back)
 * and each one's confirm plan through `ConfirmPlanStore`: the plan dates the confirm, by the change its screen had
 * seen, and names the row of each replacement. A create is walked when its confirm came before the take-back, a
 * replacement when its confirm came after the take-back before (`since`) and before this one. Replacements go first,
 * latest first, so an item the import created and then replaced is back on its create's version when its removal is
 * sent. A take-back that is no longer the import's last, or whose walk is already recorded, walks nothing.
 *
 * Each item's command id is `takeback:${importId}:${change}:${item}:${after}`: the item's instance alone would answer
 * a removal that follows a restore of the same item with the restore's receipt. An item that answers `Kept`, or that
 * is not found, is counted kept with its row; nothing an item answers fails the run.
 *
 * @category layers
 * @since 0.0.0
 */
export const TakeBackItemsLive = TakeBackItems.toLayer(
  Effect.gen(function* () {
    const imports = yield* Import
    const items = yield* Item
    const itemRows = yield* ItemRows.Progress
    const plans = yield* ConfirmPlanStore
    const held = yield* HeldItems
    return Effect.fn("TakeBackItems.run")(function* ({
      importId,
      organizationId,
      change,
      since,
      by
    }): Effect.fn.Return<TakeBackWalk, never, WorkflowEngine.WorkflowEngine | WorkflowEngine.WorkflowInstance> {
      const actor = Actor.make({
        organizationId,
        memberId: by,
        name: "Take back items",
        role: "editor",
        agent: O.none()
      })
      const prefix = itemKeyOf({ organizationId, sku: "" })
      const skuOf = (item: string): string => Str.slice(prefix.length)(item)

      const read = Effect.fn("TakeBackItems.read")(function* (): Effect.fn.Return<ReadonlyArray<Step>> {
        const state = yield* imports.get(Import.ref(importId))
        if (
          ImportState.guards.Unstaged(state) ||
          ImportState.guards.Removed(state) ||
          state.organizationId !== organizationId ||
          state.tookBackAt !== change ||
          state.walkedAt === change
        ) {
          return []
        }
        const reached = yield* held.ofImport({ organizationId, importId })
        const confirms = A.dedupe([
          ...A.map(reached.created, ({ confirm }) => confirm),
          ...A.map(reached.replaced, ({ confirm }) => confirm)
        ])
        const staged = yield* Effect.forEach(
          confirms,
          (confirm) =>
            O.match(S.decodeOption(ConfirmId)(confirm), {
              onNone: () => Effect.succeed([confirm, O.none<StagedConfirmPlan>()] as const),
              onSome: (commandId) =>
                plans.get({ organizationId, commandId }).pipe(Effect.map((plan) => [confirm, plan] as const))
            }),
          { concurrency: 1 }
        )
        const planOf = HashMap.fromIterable(staged)
        const stagedOf = (confirm: string): O.Option<StagedConfirmPlan> => O.flatten(HashMap.get(planOf, confirm))
        const restores = yield* Effect.forEach(
          A.reverse(
            A.filter(reached.replaced, (copy) =>
              O.exists(stagedOf(copy.confirm), ({ seen }) => seen >= since && seen < change)
            )
          ),
          (copy) => {
            const row = O.flatMap(stagedOf(copy.confirm), ({ plan }) =>
              A.findFirst(
                plan.rows,
                (planned) =>
                  PlannedRow.guards.update(planned) &&
                  itemKeyOf({ organizationId, sku: skuKey(planned.item) }) === copy.item
              )
            )
            return O.match(row, {
              onNone: () =>
                Effect.die(Invariant.make({ message: "A replacement of the import has no row in its confirm's plan" })),
              onSome: (planned) =>
                Effect.succeed(
                  Step.cases.Restore.make({
                    item: copy.item,
                    sku: skuOf(copy.item),
                    after: copy.replacedBy,
                    fields: copy.fields,
                    version: copy.version,
                    row: rowId({ rowNumber: planned.rowNumber, part: O.some(planned.part) })
                  })
                )
            })
          },
          { concurrency: 1 }
        )
        const removals = A.map(
          A.filter(reached.created, (row) => !O.exists(stagedOf(row.confirm), ({ seen }) => seen >= change)),
          (row) =>
            Step.cases.Remove.make({
              item: row.item,
              sku: skuOf(row.item),
              // The version the create made: `CreateItems` writes each row under `${confirm}/${row}/${part}`.
              after: `${row.confirm}/${row.row}/${row.part}`,
              row: rowId({ rowNumber: row.row, part: O.some(row.part) })
            })
        )
        return [...restores, ...removals]
      })

      type WalkError =
        | ConsistencyTimeout
        | Effect.Error<ReturnType<typeof items.send<RemoveItem.Command>>>
        | Effect.Error<ReturnType<typeof items.send<RestoreItem.Command>>>
      const walk = Effect.fn("TakeBackItems.walk")(
        function* (step: Step): Effect.fn.Return<Walked, WalkError, CurrentActor> {
          const commandId = `takeback:${importId}:${change}:${step.item}:${step.after}`
          if (Step.guards.Restore(step)) {
            const answered = yield* items
              .send(
                RestoreItem.Command.make({
                  organizationId,
                  sku: step.sku,
                  after: step.after,
                  fields: step.fields,
                  version: step.version,
                  importId
                }),
                { commandId }
              )
              .pipe(
                Effect.asSome,
                Effect.catchTag("ItemNotFound", () => Effect.succeedNone),
                Effect.orDie
              )
            if (O.isSome(answered)) yield* itemRows.caughtUp(answered.value)
            return O.exists(answered, (receipt) => RestoreItem.Outcome.is.Restored(receipt.reply.outcome))
              ? Walked.cases.Restored.make({})
              : Walked.cases.Kept.make({ detail: ItemKept.make({ row: step.row, why: "replacedChangedSince" }) })
          }
          const answered = yield* items
            .send(RemoveItem.Command.make({ organizationId, sku: step.sku, after: step.after, importId }), {
              commandId
            })
            .pipe(
              Effect.asSome,
              Effect.catchTag("ItemNotFound", () => Effect.succeedNone),
              Effect.orDie
            )
          if (O.isSome(answered)) yield* itemRows.caughtUp(answered.value)
          return O.exists(answered, (receipt) => RemoveItem.Outcome.is.Removed(receipt.reply.outcome))
            ? Walked.cases.Removed.make({})
            : Walked.cases.Kept.make({ detail: ItemKept.make({ row: step.row, why: "createdChangedSince" }) })
        },
        Effect.orDie,
        Effect.provideService(CurrentActor, actor)
      )

      const toWalk = yield* Activity.make({ name: "TakeBackItems.read", success: steps, execute: read() })
      const walked = yield* Effect.forEach(
        toWalk,
        (step, index) => Activity.make({ name: `TakeBackItems.item/${index}`, success: Walked, execute: walk(step) }),
        { concurrency: 1 }
      )
      const kept = A.map(A.filter(walked, Walked.guards.Kept), ({ detail }) => detail)
      const done = TakeBackWalk.make({
        removed: A.filter(walked, Walked.guards.Removed).length,
        restored: A.filter(walked, Walked.guards.Restored).length,
        kept: A.filter(kept, ({ why }) => why === "createdChangedSince").length,
        keptReplaced: A.filter(kept, ({ why }) => why === "replacedChangedSince").length,
        keptRows: kept
      })
      // BRIDGE (host-18, catalog-22): the take-back's counts are D1's (the endpoint sent what D1 keeps), the walk's
      // are the model's. An edit made on the Items page reaches only D1 until `EditItem` (catalog-31, move 4), so the
      // two can differ: D1's take-back stands and the difference is logged, once, in this last step (Benjamin,
      // 2026-11-30, "D1 wins and the disagreement is logged").
      const disagreed = Effect.fn("TakeBackItems.disagreed")(function* (): Effect.fn.Return<void> {
        const state = yield* imports.get(Import.ref(importId))
        if (
          ImportState.guards.TakenBack(state) &&
          state.tookBackAt === change &&
          state.walkedAt !== change &&
          (state.kept !== done.kept || state.removed !== done.removed)
        ) {
          yield* Effect.logWarning("The catalog's model and D1 disagree: D1's write goes ahead", {
            importId,
            takeBack: change,
            d1: { removed: state.removed, kept: state.kept },
            model: { removed: done.removed, kept: done.kept, keptRows: done.keptRows }
          })
        }
      })
      yield* Activity.make({
        name: "TakeBackItems.finished",
        execute: disagreed().pipe(
          Effect.andThen(
            imports.send(MarkItemsTakenBack.Command.make({ importId, takeBack: change, ...done }), {
              commandId: `items-taken-back/${importId}/${change}`
            })
          ),
          Effect.provideService(CurrentActor, actor),
          Effect.orDie,
          Effect.asVoid
        )
      })
      return done
    })
  })
)
